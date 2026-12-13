import "server-only"

import { createHash, timingSafeEqual } from "node:crypto"

import { NextResponse } from "next/server"

/**
 * Guards /api/v1/*. These endpoints are ONLY for the public website's server
 * (never a browser; 宝塔 should return 404 for /api/v1/ on the public admin
 * domain). They require:
 *   1. Authorization: Bearer <INTERNAL_API_KEY>   (constant-time compare)
 *   2. Optionally, the caller's IP to be in INTERNAL_API_ALLOWED_IPS
 * Returns a NextResponse to send back when the request is rejected, else null.
 */
export function rejectUnlessInternal(req: Request): NextResponse | null {
  const expected = process.env.INTERNAL_API_KEY
  if (!expected || expected.length < 32) {
    console.error("INTERNAL_API_KEY is missing or shorter than 32 characters")
    return NextResponse.json({ error: "unavailable" }, { status: 503 })
  }

  const header = req.headers.get("authorization") ?? ""
  const provided = header.startsWith("Bearer ") ? header.slice(7) : ""

  // Hash both sides so the comparison is constant-time regardless of length
  const a = createHash("sha256").update(provided).digest()
  const b = createHash("sha256").update(expected).digest()
  if (!timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const allowList = (process.env.INTERNAL_API_ALLOWED_IPS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  if (allowList.length > 0) {
    // Next.js keeps whatever X-Forwarded-For the client sends, so the caller's
    // IP can only be trusted when a reverse proxy you control sits in front of
    // the admin and appends the real address (ADMIN_TRUST_PROXY=true). We then
    // read the LAST entry — the one your proxy added. Without a proxy this
    // check is skipped; the firewall (see deploy/) does the IP filtering.
    if (process.env.ADMIN_TRUST_PROXY === "true") {
      const chain = (req.headers.get("x-forwarded-for") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
      // No X-Forwarded-For = the request didn't pass through Nginx. With the
      // admin listening on loopback only, that can only be this machine.
      const ip =
        chain.length === 0 && listensOnLoopbackOnly()
          ? "127.0.0.1"
          : normalizeIp(chain.at(-1) ?? "")
      if (!allowList.map(normalizeIp).includes(ip)) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 })
      }
    } else if (!warnedNoProxy) {
      warnedNoProxy = true
      console.warn(
        "INTERNAL_API_ALLOWED_IPS is set but ADMIN_TRUST_PROXY is not 'true': " +
          "the app-level IP check is skipped (headers can't be trusted without a proxy). " +
          "Restrict port access with the firewall rules in deploy/."
      )
    }
  }

  return null
}

let warnedNoProxy = false

export function listensOnLoopbackOnly() {
  const host = (process.env.HOST || "127.0.0.1").toLowerCase()
  return /^(127\.\d+\.\d+\.\d+|localhost|::1|\[::1\])$/.test(host)
}

/** "::ffff:127.0.0.1" → "127.0.0.1" so IPv4-mapped addresses match */
function normalizeIp(ip: string) {
  return ip.replace(/^::ffff:/i, "").toLowerCase()
}

export function hashIp(ip: string | null | undefined) {
  if (!ip) return null
  const salt = process.env.IP_HASH_SALT ?? ""
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex")
}

const NO_STORE = { "Cache-Control": "no-store" }
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE })
}

import "server-only"

import { createHash, timingSafeEqual } from "node:crypto"

import { NextResponse } from "next/server"

/**
 * Guards /api/v1/*. These endpoints are ONLY for the public website's server
 * (never a browser). They require:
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
    // Only trust x-forwarded-for when you run behind your own reverse proxy
    const ip =
      req.headers.get("x-real-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      ""
    if (!allowList.includes(ip)) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 })
    }
  }

  return null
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

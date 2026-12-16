import "server-only"

import { createHash, randomBytes } from "node:crypto"

import { headers } from "next/headers"

import type { Role, SecuritySetting } from "@prisma/client"

import { hashIp } from "@/lib/internal-api"
import { db } from "@/lib/prisma"

/* ── Security settings (single row, everything OFF until the owner turns it on) ── */

export async function getSecuritySettings(): Promise<SecuritySetting> {
  return db.securitySetting.upsert({
    where: { id: "security" },
    create: { id: "security" },
    update: {},
  })
}

/** Methods the owner currently allows (empty when 2FA is switched off) */
export function allowedMethods(s: SecuritySetting) {
  return {
    totp: s.twoFactorEnabled && s.totpEnabled,
    passkey: s.twoFactorEnabled && s.passkeyEnabled,
  }
}

export function roleRequires2fa(s: SecuritySetting, role: Role) {
  const m = allowedMethods(s)
  if (!m.totp && !m.passkey) return false
  switch (role) {
    case "OWNER":
      return s.requireOwner
    case "STAFF":
    case "DISPATCHER":
      return s.requireStaff
    case "AGENCY_ADMIN":
    case "AGENCY_MEMBER":
      return s.requireAgency
    case "PROCESSOR":
      return s.requireProcessor
  }
}

/** Which allowed methods this user has actually set up */
export async function userMethods(userId: string, s: SecuritySetting) {
  const m = allowedMethods(s)
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { totpEnabledAt: true, _count: { select: { passkeys: true } } },
  })
  return {
    totp: m.totp && !!user?.totpEnabledAt,
    passkey: m.passkey && (user?._count.passkeys ?? 0) > 0,
  }
}

/* ── Client IP ─────────────────────────────────────────────────────────────
   Behind 宝塔 Nginx (ADMIN_TRUST_PROXY=true) the real IP is the LAST
   X-Forwarded-For entry (the one Nginx appended). Otherwise best effort. */

export async function clientIpHash() {
  const h = await headers()
  const chain =
    h
      .get("x-forwarded-for")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean) ?? []
  const ip =
    process.env.ADMIN_TRUST_PROXY === "true"
      ? chain.at(-1)
      : (chain[0] ?? h.get("x-real-ip"))
  return hashIp(ip ?? "unknown") ?? "unknown"
}

/* ── IP rate limit: 10 failures in 15 minutes → wait 15 minutes ─────────── */

const IP_WINDOW_MS = 15 * 60 * 1000
const IP_MAX_FAILURES = 10

export async function ipIsBlocked(ipHash: string, s: SecuritySetting) {
  if (!s.ipLoginLimitEnabled) return false
  const failures = await db.loginAttempt.count({
    where: {
      ipHash,
      success: false,
      createdAt: { gte: new Date(Date.now() - IP_WINDOW_MS) },
    },
  })
  return failures >= IP_MAX_FAILURES
}

export async function recordAttempt(ipHash: string, success: boolean) {
  await db.loginAttempt.create({ data: { ipHash, success } })
  // Housekeeping: drop records older than a day
  if (Math.random() < 0.05) {
    await db.loginAttempt.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } },
    })
    await db.loginTicket.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    })
  }
}

/* ── Login tickets ──────────────────────────────────────────────────────────
   Proof that the password step passed. Random 256-bit token held by the
   browser (we store only its hash), bound to the caller's IP, valid 5 minutes,
   at most 5 wrong codes, single use. */

export type TicketStage =
  | "verify"
  | "enroll"
  | "done"
  | "acct_totp"
  | "acct_passkey"

const TICKET_TTL_MS = 5 * 60 * 1000
const MAX_TICKET_ATTEMPTS = 5

const sha = (t: string) => createHash("sha256").update(t).digest("hex")

export async function createTicket(
  userId: string,
  stage: TicketStage,
  ipHash: string,
  challenge?: string
) {
  const token = randomBytes(32).toString("base64url")
  await db.loginTicket.create({
    data: {
      tokenHash: sha(token),
      userId,
      stage,
      ipHash,
      challenge,
      expiresAt: new Date(Date.now() + TICKET_TTL_MS),
    },
  })
  return token
}

export async function loadTicket(
  token: unknown,
  stages: TicketStage[],
  ipHash: string
) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100)
    return null
  const t = await db.loginTicket.findUnique({
    where: { tokenHash: sha(token) },
  })
  if (
    !t ||
    t.expiresAt < new Date() ||
    !stages.includes(t.stage as TicketStage)
  )
    return null
  if (t.ipHash && t.ipHash !== ipHash) return null
  if (t.attempts >= MAX_TICKET_ATTEMPTS) {
    await db.loginTicket.delete({ where: { id: t.id } }).catch(() => {})
    return null
  }
  return t
}

export async function failTicket(id: string) {
  await db.loginTicket
    .update({ where: { id }, data: { attempts: { increment: 1 } } })
    .catch(() => {})
}

export async function updateTicket(
  id: string,
  data: { stage?: TicketStage; challenge?: string | null }
) {
  await db.loginTicket.update({ where: { id }, data })
}

/** Single use: returns the ticket only if it was still there to delete */
export async function consumeTicket(
  token: unknown,
  stage: TicketStage,
  ipHash: string
) {
  const t = await loadTicket(token, [stage], ipHash)
  if (!t) return null
  const deleted = await db.loginTicket.deleteMany({ where: { id: t.id } })
  return deleted.count === 1 ? t : null
}

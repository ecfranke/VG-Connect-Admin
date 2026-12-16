"use server"

/**
 * Sign-in, step by step. Nothing here creates a session by itself: each step
 * moves a short-lived ticket forward, and NextAuth only accepts a ticket that
 * has reached "done" (see configs/next-auth.ts).
 *
 *   startLogin(email, password)  → "done" | "verify" (has 2FA) | "enroll" (must set it up)
 *   verifyTotpLogin / passkeyLogin*   "verify" → "done"
 *   enrollTotp* / enrollPasskey*      "enroll" → "done"
 */
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server"
import bcrypt from "bcryptjs"
import QRCode from "qrcode"
import { z } from "zod"

import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server"

import { SignInSchema } from "@/schemas/sign-in-schema"

import { audit } from "@/lib/auth"
import {
  allowedMethods,
  clientIpHash,
  createTicket,
  failTicket,
  getSecuritySettings,
  ipIsBlocked,
  loadTicket,
  recordAttempt,
  roleRequires2fa,
  updateTicket,
  userMethods,
} from "@/lib/login-security"
import { registrationOptionsFor, savePasskey } from "@/lib/passkeys"
import { db } from "@/lib/prisma"
import { open, seal } from "@/lib/secret-box"
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp"
import { relyingParty } from "@/lib/webauthn"

export type LoginError =
  | "invalid"
  | "locked"
  | "ip_blocked"
  | "expired"
  | "bad_code"
  | "passkey_failed"
  | "server"

export type LoginStep =
  | { ok: true; next: "done"; token: string }
  | {
      ok: true
      next: "verify"
      token: string
      methods: { totp: boolean; passkey: boolean }
    }
  | {
      ok: true
      next: "enroll"
      token: string
      methods: { totp: boolean; passkey: boolean }
    }
  | { ok: false; error: LoginError }

const MAX_FAILED_ATTEMPTS = 5
const LOCK_MINUTES = 15
// Real bcrypt hash so a missing account takes as long as a wrong password
const DUMMY_HASH =
  "$2a$12$8MkW5DyMvwAdfHF5dXRNx.p848axMykhLNgqPdmFCCzEGR68Yl4NO"

/* ── Step 1: password ───────────────────────────────────────────────────── */

export async function startLogin(input: unknown): Promise<LoginStep> {
  const settings = await getSecuritySettings()
  const ipHash = await clientIpHash()
  if (await ipIsBlocked(ipHash, settings))
    return { ok: false, error: "ip_blocked" }

  const parsed = SignInSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "invalid" }

  const email = parsed.data.email.toLowerCase().trim()
  const user = await db.user.findUnique({
    where: { email },
    include: { agency: { select: { active: true } } },
  })
  const passwordOk = await bcrypt.compare(
    parsed.data.password,
    user?.passwordHash ?? DUMMY_HASH
  )

  // A disabled agency locks out all of its accounts
  if (
    !user ||
    !user.active ||
    user.deletedAt ||
    (user.agency && !user.agency.active)
  ) {
    await recordAttempt(ipHash, false)
    return { ok: false, error: "invalid" }
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await recordAttempt(ipHash, false)
    return { ok: false, error: "locked" }
  }
  if (!passwordOk) {
    const failed = user.failedLoginCount + 1
    const lock = failed >= MAX_FAILED_ATTEMPTS
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: lock ? 0 : failed,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      },
    })
    await recordAttempt(ipHash, false)
    await audit(user.id, "login_failed", "User", user.id)
    return { ok: false, error: lock ? "locked" : "invalid" }
  }

  await db.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null },
  })

  const has = await userMethods(user.id, settings)
  if (has.totp || has.passkey) {
    return {
      ok: true,
      next: "verify",
      methods: has,
      token: await createTicket(user.id, "verify", ipHash),
    }
  }
  if (roleRequires2fa(settings, user.role)) {
    return {
      ok: true,
      next: "enroll",
      methods: allowedMethods(settings),
      token: await createTicket(user.id, "enroll", ipHash),
    }
  }
  await recordAttempt(ipHash, true)
  return {
    ok: true,
    next: "done",
    token: await createTicket(user.id, "done", ipHash),
  }
}

/* ── Step 2a: authenticator code ────────────────────────────────────────── */

const CodeSchema = z.object({ token: z.string(), code: z.string().max(10) })

export async function verifyTotpLogin(input: unknown) {
  const parsed = CodeSchema.safeParse(input)
  if (!parsed.success)
    return { ok: false as const, error: "bad_code" as LoginError }
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  if (await ipIsBlocked(ipHash, settings))
    return { ok: false as const, error: "ip_blocked" as LoginError }

  const ticket = await loadTicket(parsed.data.token, ["verify"], ipHash)
  if (!ticket || !allowedMethods(settings).totp)
    return { ok: false as const, error: "expired" as LoginError }

  const user = await db.user.findUnique({ where: { id: ticket.userId } })
  if (!user?.totpSecretEnc)
    return { ok: false as const, error: "expired" as LoginError }

  const step = verifyTotp(
    open(user.totpSecretEnc),
    parsed.data.code,
    user.totpLastStep
  )
  if (step === null) {
    await failTicket(ticket.id)
    await recordAttempt(ipHash, false)
    return { ok: false as const, error: "bad_code" as LoginError }
  }
  // Optimistic update so the same code can't be used twice, even concurrently
  const updated = await db.user.updateMany({
    where: {
      id: user.id,
      OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }],
    },
    data: { totpLastStep: step },
  })
  if (updated.count !== 1)
    return { ok: false as const, error: "bad_code" as LoginError }

  await updateTicket(ticket.id, { stage: "done" })
  await recordAttempt(ipHash, true)
  return { ok: true as const }
}

/* ── Step 2b: passkey ───────────────────────────────────────────────────── */

export async function passkeyLoginOptions(token: unknown) {
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  const ticket = await loadTicket(token, ["verify"], ipHash)
  if (!ticket || !allowedMethods(settings).passkey)
    return { ok: false as const, error: "expired" as LoginError }

  const passkeys = await db.passkey.findMany({
    where: { userId: ticket.userId },
  })
  const rp = relyingParty()
  const options = await generateAuthenticationOptions({
    rpID: rp.rpID,
    userVerification: "preferred",
    allowCredentials: passkeys.map((p) => ({
      id: p.credentialId,
      transports: p.transports as never,
    })),
  })
  await updateTicket(ticket.id, { challenge: options.challenge })
  return { ok: true as const, options }
}

export async function passkeyLoginVerify(
  token: unknown,
  response: AuthenticationResponseJSON
) {
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  if (await ipIsBlocked(ipHash, settings))
    return { ok: false as const, error: "ip_blocked" as LoginError }
  const ticket = await loadTicket(token, ["verify"], ipHash)
  if (!ticket?.challenge || !allowedMethods(settings).passkey) {
    return { ok: false as const, error: "expired" as LoginError }
  }

  const passkey = await db.passkey.findFirst({
    where: { userId: ticket.userId, credentialId: String(response?.id ?? "") },
  })
  const rp = relyingParty()
  try {
    if (!passkey) throw new Error("unknown credential")
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: ticket.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: false,
      credential: {
        id: passkey.credentialId,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: passkey.transports,
      },
    })
    if (!result.verified) throw new Error("not verified")
    await db.passkey.update({
      where: { id: passkey.id },
      data: {
        counter: result.authenticationInfo.newCounter,
        lastUsedAt: new Date(),
      },
    })
  } catch {
    await failTicket(ticket.id)
    await updateTicket(ticket.id, { challenge: null })
    await recordAttempt(ipHash, false)
    return { ok: false as const, error: "passkey_failed" as LoginError }
  }

  await updateTicket(ticket.id, { stage: "done", challenge: null })
  await recordAttempt(ipHash, true)
  return { ok: true as const }
}

/* ── Forced enrollment (role requires 2FA, none set up yet) ─────────────── */

async function qrFor(secret: string, email: string) {
  return QRCode.toDataURL(otpauthUri(secret, email, "VG Connect"), {
    margin: 1,
    width: 220,
  })
}

export async function enrollTotpStart(token: unknown) {
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  const ticket = await loadTicket(token, ["enroll"], ipHash)
  if (!ticket || !allowedMethods(settings).totp)
    return { ok: false as const, error: "expired" as LoginError }
  const user = await db.user.findUnique({
    where: { id: ticket.userId },
    select: { email: true },
  })
  const secret = generateTotpSecret()
  await updateTicket(ticket.id, { challenge: seal(secret) })
  return { ok: true as const, secret, qr: await qrFor(secret, user!.email) }
}

export async function enrollTotpConfirm(input: unknown) {
  const parsed = CodeSchema.safeParse(input)
  if (!parsed.success)
    return { ok: false as const, error: "bad_code" as LoginError }
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  const ticket = await loadTicket(parsed.data.token, ["enroll"], ipHash)
  if (!ticket?.challenge || !allowedMethods(settings).totp) {
    return { ok: false as const, error: "expired" as LoginError }
  }
  const secret = open(ticket.challenge)
  const step = verifyTotp(secret, parsed.data.code)
  if (step === null) {
    await failTicket(ticket.id)
    return { ok: false as const, error: "bad_code" as LoginError }
  }
  await db.user.update({
    where: { id: ticket.userId },
    data: {
      totpSecretEnc: seal(secret),
      totpEnabledAt: new Date(),
      totpLastStep: step,
    },
  })
  await audit(ticket.userId, "totp_enabled", "User", ticket.userId)
  await updateTicket(ticket.id, { stage: "done", challenge: null })
  await recordAttempt(ipHash, true)
  return { ok: true as const }
}

export async function enrollPasskeyOptions(token: unknown) {
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  const ticket = await loadTicket(token, ["enroll"], ipHash)
  if (!ticket || !allowedMethods(settings).passkey)
    return { ok: false as const, error: "expired" as LoginError }
  const options = await registrationOptionsFor(ticket.userId)
  await updateTicket(ticket.id, { challenge: options.challenge })
  return { ok: true as const, options }
}

export async function enrollPasskeyVerify(
  token: unknown,
  response: RegistrationResponseJSON,
  name: unknown
) {
  const ipHash = await clientIpHash()
  const settings = await getSecuritySettings()
  const ticket = await loadTicket(token, ["enroll"], ipHash)
  if (!ticket?.challenge || !allowedMethods(settings).passkey) {
    return { ok: false as const, error: "expired" as LoginError }
  }
  const saved = await savePasskey(
    ticket.userId,
    ticket.challenge,
    response,
    name
  )
  if (!saved) {
    await failTicket(ticket.id)
    return { ok: false as const, error: "passkey_failed" as LoginError }
  }
  await updateTicket(ticket.id, { stage: "done", challenge: null })
  await recordAttempt(ipHash, true)
  return { ok: true as const }
}

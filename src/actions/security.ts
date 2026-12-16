"use server"

import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import QRCode from "qrcode"
import { z } from "zod"

import type { RegistrationResponseJSON } from "@simplewebauthn/server"
import type { ActionResult } from "./catalog"

import { managesUser } from "@/lib/access"
import { audit, authenticateUser } from "@/lib/auth"
import {
  allowedMethods,
  clientIpHash,
  consumeTicket,
  createTicket,
  failTicket,
  getSecuritySettings,
  loadTicket,
  roleRequires2fa,
} from "@/lib/login-security"
import { registrationOptionsFor, savePasskey } from "@/lib/passkeys"
import { db } from "@/lib/prisma"
import { open, seal } from "@/lib/secret-box"
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp"

/* ── Owner: security settings ───────────────────────────────────────────── */

const SettingsSchema = z
  .object({
    ipLoginLimitEnabled: z.boolean(),
    twoFactorEnabled: z.boolean(),
    totpEnabled: z.boolean(),
    passkeyEnabled: z.boolean(),
    requireOwner: z.boolean(),
    requireStaff: z.boolean(),
    requireAgency: z.boolean(),
    requireProcessor: z.boolean(),
  })
  .refine(
    (v) =>
      !(
        v.requireOwner ||
        v.requireStaff ||
        v.requireAgency ||
        v.requireProcessor
      ) ||
      (v.twoFactorEnabled && (v.totpEnabled || v.passkeyEnabled)),
    { message: "needs_method" }
  )

export async function saveSecuritySettings(
  input: unknown
): Promise<ActionResult> {
  const me = await authenticateUser(["OWNER"]).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = SettingsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "needs_method" }

  await db.securitySetting.upsert({
    where: { id: "security" },
    create: { id: "security", ...parsed.data },
    update: parsed.data,
  })
  await audit(me.id, "update", "SecuritySetting", "security", parsed.data)
  revalidatePath("/", "layout")
  return { ok: true }
}

/* ── Reset someone's two-step verification (super admin; agency admin for
   their own reps) ───────────────────────────────────────────────────────── */

export async function resetUserTwoFactor(
  userId: unknown
): Promise<ActionResult> {
  const me = await authenticateUser(["OWNER", "AGENCY_ADMIN"]).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const id = z.string().uuid().safeParse(userId)
  if (!id.success) return { ok: false, error: "validation" }
  const who = await db.user.findUnique({
    where: { id: id.data },
    select: { id: true, role: true, agencyId: true },
  })
  if (!who || !managesUser(me, who)) return { ok: false, error: "forbidden" }

  await db.$transaction([
    db.passkey.deleteMany({ where: { userId: id.data } }),
    db.user.update({
      where: { id: id.data },
      data: {
        totpSecretEnc: null,
        totpEnabledAt: null,
        totpLastStep: null,
        sessionVersion: { increment: 1 },
      },
    }),
  ])
  await audit(me.id, "reset_2fa", "User", id.data)
  revalidatePath("/", "layout")
  return { ok: true }
}

/* ── Everyone: own two-step methods (account page) ──────────────────────── */

async function me() {
  return authenticateUser().catch(() => null)
}

export async function accountTotpStart() {
  const user = await me()
  if (!user) return { ok: false as const, error: "forbidden" }
  const settings = await getSecuritySettings()
  if (!allowedMethods(settings).totp)
    return { ok: false as const, error: "disabled" }
  const secret = generateTotpSecret()
  const token = await createTicket(
    user.id,
    "acct_totp",
    await clientIpHash(),
    seal(secret)
  )
  const qr = await QRCode.toDataURL(
    otpauthUri(secret, user.email, "VG Connect"),
    { margin: 1, width: 220 }
  )
  return { ok: true as const, token, secret, qr }
}

export async function accountTotpConfirm(
  input: unknown
): Promise<ActionResult> {
  const user = await me()
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = z
    .object({ token: z.string(), code: z.string().max(10) })
    .safeParse(input)
  if (!parsed.success) return { ok: false, error: "bad_code" }
  const ipHash = await clientIpHash()
  const ticket = await loadTicket(parsed.data.token, ["acct_totp"], ipHash)
  if (!ticket?.challenge || ticket.userId !== user.id)
    return { ok: false, error: "expired" }

  const secret = open(ticket.challenge)
  const step = verifyTotp(secret, parsed.data.code)
  if (step === null) {
    await failTicket(ticket.id) // at most 5 tries per QR code
    return { ok: false, error: "bad_code" }
  }
  await consumeTicket(parsed.data.token, "acct_totp", ipHash)
  await db.user.update({
    where: { id: user.id },
    data: {
      totpSecretEnc: seal(secret),
      totpEnabledAt: new Date(),
      totpLastStep: step,
    },
  })
  await audit(user.id, "totp_enabled", "User", user.id)
  revalidatePath("/", "layout")
  return { ok: true }
}

export async function accountPasskeyOptions() {
  const user = await me()
  if (!user) return { ok: false as const, error: "forbidden" }
  const settings = await getSecuritySettings()
  if (!allowedMethods(settings).passkey)
    return { ok: false as const, error: "disabled" }
  const options = await registrationOptionsFor(user.id)
  const token = await createTicket(
    user.id,
    "acct_passkey",
    await clientIpHash(),
    options.challenge
  )
  return { ok: true as const, token, options }
}

export async function accountPasskeyVerify(
  token: unknown,
  response: RegistrationResponseJSON,
  name: unknown
): Promise<ActionResult> {
  const user = await me()
  if (!user) return { ok: false, error: "forbidden" }
  const ticket = await consumeTicket(
    token,
    "acct_passkey",
    await clientIpHash()
  )
  if (!ticket?.challenge || ticket.userId !== user.id)
    return { ok: false, error: "expired" }
  const saved = await savePasskey(user.id, ticket.challenge, response, name)
  if (!saved) return { ok: false, error: "passkey_failed" }
  revalidatePath("/", "layout")
  return { ok: true }
}

/** Removing a method needs the password again, and can't leave a role that requires 2FA without one */
const RemoveSchema = z.object({
  kind: z.enum(["totp", "passkey"]),
  passkeyId: z.string().uuid().optional(),
  password: z.string().min(1).max(200),
})

export async function accountRemoveMethod(
  input: unknown
): Promise<ActionResult> {
  const user = await me()
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = RemoveSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  const full = await db.user.findUniqueOrThrow({ where: { id: user.id } })
  if (!(await bcrypt.compare(parsed.data.password, full.passwordHash))) {
    return { ok: false, error: "wrong_password" }
  }

  const settings = await getSecuritySettings()
  if (roleRequires2fa(settings, full.role)) {
    // Count working methods before/after; only block when this removal leaves none
    const allowed = allowedMethods(settings)
    const passkeys = allowed.passkey
      ? await db.passkey.count({ where: { userId: user.id } })
      : 0
    const totp = allowed.totp && full.totpEnabledAt ? 1 : 0
    const after =
      parsed.data.kind === "totp" ? passkeys : totp + Math.max(0, passkeys - 1)
    const removingWorking =
      parsed.data.kind === "totp" ? totp === 1 : passkeys > 0
    if (removingWorking && after === 0)
      return { ok: false, error: "last_method" }
  }

  if (parsed.data.kind === "totp") {
    await db.user.update({
      where: { id: user.id },
      data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null },
    })
  } else {
    const deleted = await db.passkey.deleteMany({
      where: { id: parsed.data.passkeyId, userId: user.id },
    })
    if (deleted.count !== 1) return { ok: false, error: "validation" }
  }
  await audit(user.id, `${parsed.data.kind}_removed`, "User", user.id)
  revalidatePath("/", "layout")
  return { ok: true }
}

"use server"

import { revalidatePath } from "next/cache"
import QRCode from "qrcode"
import { z } from "zod"

import { audit, authenticateUser } from "@/lib/auth"
import {
  LINK_LIFETIME_MS,
  customerSiteUrl,
  hashToken,
  linkStatus,
  linkUrl,
  newToken,
  orderInfo,
  orderLine,
} from "@/lib/links"
import { getMailer, linkEmail } from "@/lib/mailer"
import { db } from "@/lib/prisma"
import { hasDataKey, sealSecret } from "@/lib/sensitive"

type Result<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; fields?: Record<string, string[]> }

const staff = () => authenticateUser().catch(() => null)

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s || null)

const CreateSchema = z.object({
  type: z.enum(["MOBILE", "INTERNET"]),
  planId: z.string().uuid(),
  locale: z.enum(["zh", "en"]),
  name: optional(100),
  phone: optional(30),
  email: z
    .string()
    .trim()
    .max(200)
    .email()
    .or(z.literal(""))
    .transform((s) => s || null),
  note: optional(1000),
})

/** Any staff member: a one-time, 2-hour link for one plan */
export async function createLink(
  input: unknown
): Promise<Result<{ id: string }>> {
  const user = await staff()
  if (!user) return { ok: false, error: "forbidden" }
  const p = CreateSchema.safeParse(input)
  if (!p.success)
    return {
      ok: false,
      error: "validation",
      fields: p.error.flatten().fieldErrors as Record<string, string[]>,
    }
  if (!hasDataKey()) return { ok: false, error: "key" }
  if (!customerSiteUrl()) return { ok: false, error: "no_site_url" }
  const v = p.data
  const plan =
    v.type === "MOBILE"
      ? await db.mobilePlan.findFirst({
          where: { id: v.planId, status: "PUBLISHED" },
          select: { id: true },
        })
      : await db.internetPlan.findFirst({
          where: { id: v.planId, status: "PUBLISHED" },
          select: { id: true },
        })
  if (!plan)
    return { ok: false, error: "validation", fields: { planId: ["gone"] } }

  const token = newToken()
  const link = await db.inquiryLink.create({
    data: {
      ...v,
      tokenHash: hashToken(token),
      tokenEnc: sealSecret(token, "link-token"),
      createdById: user.id,
      expiresAt: new Date(Date.now() + LINK_LIFETIME_MS),
    },
    select: { id: true },
  })
  await audit(user.id, "create", "InquiryLink", link.id)
  revalidatePath("/", "layout")
  return { ok: true, id: link.id }
}

/** The link and its QR code, while it can still be used */
export async function shareLink(
  id: unknown
): Promise<Result<{ url: string; qr: string }>> {
  const user = await staff()
  if (!user) return { ok: false, error: "forbidden" }
  const lid = z.string().uuid().safeParse(id)
  if (!lid.success) return { ok: false, error: "validation" }
  const l = await db.inquiryLink.findUnique({ where: { id: lid.data } })
  if (!l) return { ok: false, error: "gone" }
  if (linkStatus(l) !== "ACTIVE") return { ok: false, error: "inactive" }
  let url: string | null
  try {
    url = linkUrl(l)
  } catch {
    return { ok: false, error: "key" }
  }
  if (!url) return { ok: false, error: "no_site_url" }
  const qr = await QRCode.toString(url, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
  })
  return { ok: true, url, qr }
}

export async function revokeLink(id: unknown): Promise<Result> {
  const user = await staff()
  if (!user) return { ok: false, error: "forbidden" }
  const lid = z.string().uuid().safeParse(id)
  if (!lid.success) return { ok: false, error: "validation" }
  const r = await db.inquiryLink.updateMany({
    where: { id: lid.data, usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  if (r.count === 0) return { ok: false, error: "inactive" }
  await audit(user.id, "revoke", "InquiryLink", lid.data)
  revalidatePath("/", "layout")
  return { ok: true }
}

const EmailSchema = z.object({
  id: z.string().uuid(),
  email: z.string().trim().max(200).email(),
})

export async function emailLink(input: unknown): Promise<Result> {
  const user = await staff()
  if (!user) return { ok: false, error: "forbidden" }
  const p = EmailSchema.safeParse(input)
  if (!p.success)
    return { ok: false, error: "validation", fields: { email: ["email"] } }
  const l = await db.inquiryLink.findUnique({ where: { id: p.data.id } })
  if (!l) return { ok: false, error: "gone" }
  if (linkStatus(l) !== "ACTIVE") return { ok: false, error: "inactive" }
  const mailer = await getMailer()
  if (!mailer) return { ok: false, error: "not_configured" }
  const url = linkUrl(l)
  const order = await orderInfo(l.type, l.planId, l.locale, l.note)
  if (!url || !order) return { ok: false, error: "gone" }
  const site = await db.siteSetting.findUnique({ where: { id: "site" } })
  const store =
    (l.locale === "zh" ? site?.storeNameZh : site?.storeNameEn) ?? "VG Connect"
  const mail = linkEmail({
    locale: l.locale === "zh" ? "zh" : "en",
    store,
    name: l.name,
    planLine: orderLine(order, l.locale),
    url,
    expiresAt: l.expiresAt,
  })
  try {
    await mailer.transport.sendMail({
      from: mailer.from,
      to: p.data.email,
      ...mail,
    })
  } catch (e) {
    console.error("Link email failed:", e)
    const code = (e as { code?: string })?.code
    return { ok: false, error: code === "EAUTH" ? "auth" : "send" }
  }
  await db.inquiryLink.update({
    where: { id: l.id },
    data: { emailedTo: p.data.email, emailedAt: new Date() },
  })
  await audit(user.id, "email", "InquiryLink", l.id, { to: p.data.email })
  revalidatePath("/", "layout")
  return { ok: true }
}

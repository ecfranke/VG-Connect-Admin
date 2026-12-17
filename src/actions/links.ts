"use server"

import { revalidatePath } from "next/cache"
import QRCode from "qrcode"
import { z } from "zod"

import type { Actor } from "@/lib/auth"

import { CAN, agencySells, linkScope } from "@/lib/access"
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
  simFeeLine,
} from "@/lib/links"
import { linkEmail, mailerFor, storeFooter } from "@/lib/mailer"
import { fullName } from "@/lib/person-name"
import { db } from "@/lib/prisma"
import { hasDataKey, sealSecret } from "@/lib/sensitive"

type Result<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; fields?: Record<string, string[]> }

/** Our staff and agency people (each agency only sees its own links) */
const staff = () => authenticateUser(CAN.placeOrders).catch(() => null)

/** A link this person may see */
async function ownLink(me: Actor, id: string) {
  return db.inquiryLink.findFirst({ where: { AND: [{ id }, linkScope(me)] } })
}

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
  firstName: optional(50),
  lastName: optional(50),
  phone: optional(30),
  email: z
    .string()
    .trim()
    .max(200)
    .email()
    .or(z.literal(""))
    .transform((s) => s || null),
  note: optional(1000),
  /** 录入订单: the staff member / agency fills the form in themselves */
  selfEntry: z.boolean().default(false),
  /** Replacement details for a returned order */
  replacesId: z.string().uuid().optional(),
})

/** A one-time, 2-hour link for one plan */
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
  const { replacesId, ...v } = p.data
  const agency = user.agency
  // Agencies: only their carriers; sending links can be switched off for them
  if (agency && !v.selfEntry && !agency.canSendLinks)
    return { ok: false, error: "no_links" }
  const plan =
    v.type === "MOBILE"
      ? await db.mobilePlan.findFirst({
          where: { id: v.planId, status: "PUBLISHED" },
          select: { id: true, carrierId: true },
        })
      : await db.internetPlan.findFirst({
          where: { id: v.planId, status: "PUBLISHED" },
          select: { id: true, carrierId: true },
        })
  if (!plan)
    return { ok: false, error: "validation", fields: { planId: ["gone"] } }
  if (agency && !(await agencySells(agency, plan.carrierId)))
    return { ok: false, error: "validation", fields: { planId: ["carrier"] } }

  // A replacement can only be made by whoever placed the returned order
  if (replacesId) {
    const order = await db.inquiry.findFirst({
      where: {
        id: replacesId,
        status: "RETURNED",
        agencyId: user.agencyId ?? null,
      },
      select: { id: true },
    })
    if (!order) return { ok: false, error: "not_returned" }
  }

  const token = newToken()
  const link = await db.inquiryLink.create({
    data: {
      ...v,
      // Combined, for lists and the email greeting
      name:
        v.firstName || v.lastName
          ? fullName(v.firstName ?? "", v.lastName ?? "")
          : null,
      replacesId: replacesId ?? null,
      agencyId: user.agencyId,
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
  const l = await ownLink(user, lid.data)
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
    where: {
      AND: [{ id: lid.data, usedAt: null, revokedAt: null }, linkScope(user)],
    },
    data: { revokedAt: new Date() },
  })
  if (r.count === 0) return { ok: false, error: "inactive" }
  await audit(user.id, "revoke", "InquiryLink", lid.data)
  revalidatePath("/", "layout")
  return { ok: true }
}

const DeleteSchema = z.array(z.string().uuid()).min(1).max(200)

/**
 * Super admin: delete links for good. An order a link produced stays — it
 * just no longer shows which link it came from; orders are deleted from
 * the order list. A customer opening a deleted link sees that it's no
 * longer valid.
 */
export async function deleteLinks(
  ids: unknown
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const user = await authenticateUser(CAN.deleteLinks).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = DeleteSchema.safeParse(ids)
  if (!parsed.success) return { ok: false, error: "validation" }

  const found = await db.inquiryLink.findMany({
    where: { id: { in: parsed.data } },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      inquiry: { select: { reference: true } },
    },
  })
  if (found.length === 0) return { ok: false, error: "gone" }
  await db.$transaction([
    db.inquiryLink.deleteMany({
      where: { id: { in: found.map((f) => f.id) } },
    }),
    db.auditLog.createMany({
      data: found.map((f) => ({
        userId: user.id,
        action: "delete",
        entity: "InquiryLink",
        entityId: f.id,
        // The audit log shows deleted items by this name
        detail: {
          name:
            [f.name || f.email || f.phone, f.inquiry?.reference]
              .filter(Boolean)
              .join(" · ") || null,
        },
      })),
    }),
  ])
  revalidatePath("/", "layout")
  return { ok: true, count: found.length }
}

const EMAILS_PER_USER_HOUR = 30
const EMAILS_PER_AGENCY_HOUR = 100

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
  const l = await ownLink(user, p.data.id)
  if (!l) return { ok: false, error: "gone" }
  if (linkStatus(l) !== "ACTIVE") return { ok: false, error: "inactive" }
  if (user.agency && !user.agency.canSendLinks)
    return { ok: false, error: "no_links" }
  // Keep our (or the agency's) mailbox from being used to spam: at most
  // 30 an hour per person, 100 an hour per agency
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000)
  const sent = (where: object) =>
    db.auditLog.count({
      where: {
        action: "email",
        entity: "InquiryLink",
        createdAt: { gte: hourAgo },
        ...where,
      },
    })
  if (
    (await sent({ userId: user.id })) >= EMAILS_PER_USER_HOUR ||
    (user.agencyId &&
      (await sent({ user: { agencyId: user.agencyId } })) >=
        EMAILS_PER_AGENCY_HOUR)
  )
    return { ok: false, error: "rate_limited" }
  const mailer = await mailerFor(user)
  if (!mailer) return { ok: false, error: "not_configured" }
  const url = linkUrl(l)
  const order = await orderInfo(l.type, l.planId, l.locale, l.note)
  if (!url || !order) return { ok: false, error: "gone" }
  const locale = l.locale === "zh" ? "zh" : "en"
  const mail = linkEmail({
    locale,
    store: await storeFooter(locale),
    // English: "Hi Mary"; Chinese: the full name
    name: locale === "en" ? (l.firstName ?? l.name) : l.name,
    planLine: orderLine(order, l.locale),
    simLine: simFeeLine(order, l.locale),
    url,
    expiresAt: l.expiresAt,
  })
  try {
    await mailer.transport.sendMail({
      from: mailer.from,
      replyTo: mailer.replyTo,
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

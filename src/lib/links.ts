import "server-only"

import { createHash, randomBytes } from "node:crypto"

import type { InquiryLink, InquiryType } from "@prisma/client"

import { db } from "@/lib/prisma"
import { openSecret } from "@/lib/sensitive"
import { simFees } from "@/lib/sim-fee"

/** A link can be opened for this long… */
export const LINK_LIFETIME_MS = 2 * 60 * 60 * 1000
/** …and, once opened in time, submitted up to this much later, so a
 *  customer who opened it at 1:59 isn't cut off halfway through the form. */
export const SUBMIT_GRACE_MS = 30 * 60 * 1000

export const newToken = () => randomBytes(24).toString("base64url")
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex")
export const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/

export type LinkStatus = "ACTIVE" | "USED" | "EXPIRED" | "REVOKED"

export function linkStatus(
  l: Pick<InquiryLink, "usedAt" | "revokedAt" | "expiresAt">,
  now = new Date()
): LinkStatus {
  if (l.usedAt) return "USED"
  if (l.revokedAt) return "REVOKED"
  if (l.expiresAt <= now) return "EXPIRED"
  return "ACTIVE"
}

/** The public website address customers open */
export function customerSiteUrl() {
  return (process.env.CUSTOMER_SITE_URL ?? "").replace(/\/+$/, "") || null
}

export function linkUrl(l: Pick<InquiryLink, "tokenEnc" | "locale">) {
  const base = customerSiteUrl()
  if (!base) return null
  const token = openSecret(l.tokenEnc, "link-token")
  return `${base}/${l.locale}/f/${token}`
}

/** What the customer is ordering, in their language (saved with the inquiry) */
export type OrderInfo = {
  type: "MOBILE" | "INTERNET"
  planId: string
  carrier: string
  plan: string
  detail: string
  billing: "PREPAID" | "POSTPAID"
  price: number
  promoPrice: number | null
  promoMonths: number | null
  contractMonths: number | null
  /** Mobile: SIM card fees (null = none) */
  simFee?: number | null
  esimFee?: number | null
  note: string | null
}

export async function orderInfo(
  type: InquiryType,
  planId: string,
  locale: string,
  note: string | null
): Promise<OrderInfo | null> {
  const zh = locale === "zh"
  const pick = (en: string, z?: string | null) => (zh && z ? z : en)
  if (type === "MOBILE") {
    const p = await db.mobilePlan.findUnique({
      where: { id: planId },
      include: { carrier: true },
    })
    if (!p) return null
    const fees = simFees(p, p.carrier)
    return {
      type: "MOBILE",
      planId,
      carrier: pick(p.carrier.name, p.carrier.nameZh),
      plan: pick(p.titleEn, p.titleZh),
      detail: [pick(p.dataEn, p.dataZh), p.network].filter(Boolean).join(" · "),
      billing: p.billing,
      price: Number(p.price),
      promoPrice: p.promoPrice == null ? null : Number(p.promoPrice),
      promoMonths: p.promoMonths,
      contractMonths: p.contractMonths,
      simFee: fees.sim,
      esimFee: fees.esim,
      note,
    }
  }
  if (type === "INTERNET") {
    const p = await db.internetPlan.findUnique({
      where: { id: planId },
      include: { carrier: true },
    })
    if (!p) return null
    return {
      type: "INTERNET",
      planId,
      carrier: pick(p.carrier.name, p.carrier.nameZh),
      plan: pick(p.titleEn, p.titleZh),
      detail: `${p.downloadMbps} / ${p.uploadMbps} Mbps · ${pick(p.dataCapEn, p.dataCapZh)}`,
      billing: p.billing,
      price: Number(p.price),
      promoPrice: p.promoPrice == null ? null : Number(p.promoPrice),
      promoMonths: p.promoMonths,
      contractMonths: p.contractMonths,
      note,
    }
  }
  return null
}

const moneyFor = (zh: boolean) => (n: number) =>
  new Intl.NumberFormat(zh ? "zh-CN" : "en-CA", {
    style: "currency",
    currency: "CAD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: n % 1 ? 2 : 0,
  }).format(n)

/** One line for an email: "Rogers · BYOD 160GB · $40/mo." */
export function orderLine(o: OrderInfo, locale: string) {
  const zh = locale === "zh"
  const money = moneyFor(zh)
  const now = o.promoPrice ?? o.price
  return `${o.carrier} · ${o.plan} · ${money(now)}${zh ? "/月" : "/mo."}`
}

/** "SIM 卡费（一次性）：实体 SIM $25 · eSIM $10" (null when there's no fee) */
export function simFeeLine(
  o: Pick<OrderInfo, "simFee" | "esimFee">,
  locale: string
) {
  const zh = locale === "zh"
  const money = moneyFor(zh)
  const parts = [
    o.simFee ? `${zh ? "实体 SIM" : "Physical SIM"} ${money(o.simFee)}` : null,
    o.esimFee ? `eSIM ${money(o.esimFee)}` : null,
  ].filter(Boolean)
  if (!parts.length) return null
  return `${zh ? "SIM 卡费（一次性）：" : "SIM card fee (one-time): "}${parts.join(" · ")}`
}

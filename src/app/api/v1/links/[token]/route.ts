import { json, rejectUnlessInternal } from "@/lib/internal-api"
import { linkTerms } from "@/lib/link-terms"
import {
  SUBMIT_GRACE_MS,
  TOKEN_RE,
  hashToken,
  linkStatus,
  orderInfo,
} from "@/lib/links"
import { splitName } from "@/lib/person-name"
import { db } from "@/lib/prisma"

export const dynamic = "force-dynamic"

/**
 * The public site opens a customer link: what plan, the order info, the
 * terms to accept, and any details the staff member pre-filled.
 * 404 unknown token · 410 used / expired / revoked.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> }
) {
  const rejected = rejectUnlessInternal(req)
  if (rejected) return rejected
  const { token } = await ctx.params
  if (!TOKEN_RE.test(token)) return json({ error: "not_found" }, 404)

  const link = await db.inquiryLink.findUnique({
    where: { tokenHash: hashToken(token) },
  })
  if (!link) return json({ error: "not_found" }, 404)

  const now = new Date()
  const status = linkStatus(link, now)
  // Opened in time → may still submit within the grace period
  const stillOpen =
    status === "EXPIRED" &&
    link.openedAt &&
    now.getTime() < link.expiresAt.getTime() + SUBMIT_GRACE_MS
  if (status !== "ACTIVE" && !stillOpen)
    return json({ error: "inactive", status }, 410)

  // The page's language (the customer may have switched); default: the link's
  const asked = new URL(req.url).searchParams.get("locale")
  const locale = asked === "zh" || asked === "en" ? asked : link.locale
  const [order, settings] = await Promise.all([
    orderInfo(link.type, link.planId, locale, link.note),
    db.siteSetting.findUnique({
      where: { id: "site" },
      select: { linkTermsZh: true, linkTermsEn: true },
    }),
  ])
  if (!order) return json({ error: "inactive", status: "EXPIRED" }, 410)

  if (!link.openedAt)
    await db.inquiryLink.update({
      where: { id: link.id },
      data: { openedAt: now },
    })
  const openedAt = link.openedAt ?? now

  return json({
    type: link.type,
    planId: link.planId,
    locale: link.locale,
    prefill: {
      // Links made before names were split only have `name`
      ...(link.firstName || link.lastName
        ? { firstName: link.firstName, lastName: link.lastName }
        : link.name
          ? splitName(link.name)
          : { firstName: null, lastName: null }),
      phone: link.phone,
      email: link.email,
    },
    order,
    terms: linkTerms(locale === "zh" ? "zh" : "en", settings),
    expiresAt: link.expiresAt.toISOString(),
    // Last moment a submission is accepted
    submitBy: new Date(
      Math.max(link.expiresAt.getTime(), openedAt.getTime()) + SUBMIT_GRACE_MS
    ).toISOString(),
  })
}

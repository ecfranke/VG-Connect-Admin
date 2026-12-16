import { notFound } from "next/navigation"

import type { PromotionInput } from "@/schemas/catalog-schema"
import type { LocaleType } from "@/types"
import type { Metadata } from "next"
import type { PlanOption } from "../_components/plan-picker"

import { money, pick, toLocalInput } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { DealForm } from "../_components/deal-form"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Deal" }
export const dynamic = "force-dynamic"

export default async function DealEditPage(props: {
  params: Promise<{ lang: string; id: string }>
}) {
  const { id } = await props.params
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const isNew = id === "new"
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const [deal, carriers] = await Promise.all([
    isNew
      ? null
      : db.promotion.findUnique({
          where: { id },
          include: {
            mobilePlans: { select: { id: true } },
            internetPlans: { select: { id: true } },
          },
        }),
    db.carrier.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ])
  const notArchived = { status: { not: "ARCHIVED" as const } }
  const [mobilePlans, internetPlans] = await Promise.all([
    db.mobilePlan.findMany({
      where: notArchived,
      include: { carrier: true },
      orderBy: [
        { carrier: { sortOrder: "asc" } },
        { sortOrder: "asc" },
        { price: "asc" },
      ],
    }),
    db.internetPlan.findMany({
      where: notArchived,
      include: { carrier: true },
      orderBy: [
        { carrier: { sortOrder: "asc" } },
        { sortOrder: "asc" },
        { price: "asc" },
      ],
    }),
  ])
  const perMonth = d.deals.perMonth
  const plans: PlanOption[] = [
    ...mobilePlans.map((p) => ({
      id: p.id,
      kind: "mobile" as const,
      title: pick(p.titleEn, p.titleZh, lang),
      detail: `${pick(p.dataEn, p.dataZh, lang)} · ${p.network}`,
      price: `${money(Number(p.promoPrice ?? p.price), lang)}${perMonth}`,
      amount: Number(p.promoPrice ?? p.price),
      carrierId: p.carrierId,
      carrierName: p.carrier.name,
      color: p.carrier.brandColor,
      published: p.status === "PUBLISHED" && p.carrier.active,
    })),
    ...internetPlans.map((p) => ({
      id: p.id,
      kind: "internet" as const,
      title: pick(p.titleEn, p.titleZh, lang),
      detail: `${p.downloadMbps >= 1000 ? `${p.downloadMbps / 1000} Gbps` : `${p.downloadMbps} Mbps`} · ${d.internetTech[p.technology] ?? p.technology}`,
      price: `${money(Number(p.promoPrice ?? p.price), lang)}${perMonth}`,
      amount: Number(p.promoPrice ?? p.price),
      carrierId: p.carrierId,
      carrierName: p.carrier.name,
      color: p.carrier.brandColor,
      published: p.status === "PUBLISHED" && p.carrier.active,
    })),
  ]
  if (!isNew && !deal) notFound()

  const initial: PromotionInput | undefined = deal
    ? {
        carrierId: deal.carrierId ?? "all",
        titleEn: deal.titleEn,
        titleZh: deal.titleZh ?? "",
        subtitleEn: deal.subtitleEn ?? "",
        subtitleZh: deal.subtitleZh ?? "",
        highlightEn: deal.highlightEn ?? "",
        highlightZh: deal.highlightZh ?? "",
        highlightNoteEn: deal.highlightNoteEn ?? "",
        highlightNoteZh: deal.highlightNoteZh ?? "",
        bodyEn: deal.bodyEn ?? "",
        bodyZh: deal.bodyZh ?? "",
        category: deal.category as PromotionInput["category"],
        ctaLabelEn: deal.ctaLabelEn ?? "",
        ctaLabelZh: deal.ctaLabelZh ?? "",
        theme: deal.theme as PromotionInput["theme"],
        startsAt: toLocalInput(deal.startsAt) as never,
        endsAt: toLocalInput(deal.endsAt) as never,
        featured: deal.featured,
        status: deal.status,
        sortOrder: deal.sortOrder,
        planMode:
          deal.mobilePlans.length + deal.internetPlans.length > 0
            ? "plans"
            : "none",
        mobilePlanIds: deal.mobilePlans.map((p) => p.id),
        internetPlanIds: deal.internetPlans.map((p) => p.id),
      }
    : undefined

  return (
    <PageBody>
      <DealForm
        lang={lang}
        id={deal?.id}
        initial={initial}
        plans={plans}
        carriers={carriers.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.brandColor,
        }))}
        d={{
          deals: d.deals,
          plans: d.plans,
          common: d.common,
          status: d.status,
        }}
      />
    </PageBody>
  )
}

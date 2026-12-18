import type { LocaleType } from "@/types"
import type { Prisma, PublishStatus } from "@prisma/client"
import type { Metadata } from "next"

import { money, pick } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { CatalogList } from "@/components/admin/catalog-list"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { CarrierDot, StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Mobile Plans" }
export const dynamic = "force-dynamic"

const STATUSES: PublishStatus[] = ["PUBLISHED", "DRAFT", "ARCHIVED"]

export default async function MobilePlansPage(props: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ status?: string; carrier?: string; q?: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const sp = await props.searchParams
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const status = STATUSES.includes(sp.status as PublishStatus)
    ? (sp.status as PublishStatus)
    : undefined
  const q = (sp.q ?? "").trim().slice(0, 80)
  const where: Prisma.MobilePlanWhereInput = {
    ...(status ? { status } : { status: { not: "ARCHIVED" } }),
    ...(q
      ? {
          OR: [
            { titleEn: { contains: q, mode: "insensitive" } },
            { titleZh: { contains: q } },
          ],
        }
      : {}),
  }
  const plans = await db.mobilePlan.findMany({
    where,
    include: { carrier: true },
    // Same order as the public site: the plan's sort order, then price
    orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
  })

  const base = `/${lang}/mobile-plans`
  const filters = [
    { label: d.common.all, href: base, active: !status },
    ...STATUSES.map((s) => ({
      label: d.status[s],
      href: `${base}?status=${s}`,
      active: status === s,
    })),
  ]

  return (
    <PageBody>
      <PageHeader
        title={d.plans.mobileTitle}
        subtitle={d.plans.mobileSubtitle}
      />
      <CatalogList
        newHref={`${base}/new`}
        newLabel={d.plans.add}
        featuredLabel={d.common.featured}
        orderLabel={d.common.sortOrder}
        emptyText={d.common.noData}
        filters={filters}
        search={{
          name: "q",
          value: q,
          placeholder: d.plans.searchPlaceholder,
          label: d.common.search,
          hidden: status ? { status } : undefined,
        }}
        columns={[
          d.plans.listName,
          d.plans.carrier,
          d.plans.data,
          d.plans.paymentOption,
          d.plans.price,
          d.common.status,
        ]}
        rows={plans.map((p) => ({
          id: p.id,
          order: p.sortOrder,
          href: `${base}/${p.id}`,
          title: pick(p.titleEn, p.titleZh, lang),
          subtitle: p.badgeEn ? pick(p.badgeEn, p.badgeZh, lang) : undefined,
          featured: p.featured,
          cells: [
            <CarrierDot
              key="c"
              color={p.carrier.brandColor}
              name={pick(p.carrier.name, p.carrier.nameZh, lang)}
            />,
            <span key="d" className="whitespace-nowrap">
              {pick(p.dataEn, p.dataZh, lang)} · {p.network}
            </span>,
            `${d.billing[p.billing]} · ${d.paymentOption[p.paymentOption]}`,
            <span key="p" className="tabular-nums whitespace-nowrap">
              {p.promoPrice != null ? (
                <>
                  {money(Number(p.promoPrice), lang)}
                  <s className="ms-1.5 text-xs text-muted-foreground">
                    {money(Number(p.price), lang)}
                  </s>
                </>
              ) : (
                money(Number(p.price), lang)
              )}
            </span>,
            <StatusBadge
              key="s"
              status={p.status}
              label={d.status[p.status]}
            />,
          ],
        }))}
      />
    </PageBody>
  )
}

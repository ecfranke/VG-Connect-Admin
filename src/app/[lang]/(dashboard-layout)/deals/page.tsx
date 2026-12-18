import type { LocaleType } from "@/types"
import type { PublishStatus } from "@prisma/client"
import type { Metadata } from "next"

import { dateOnly, pick } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { CatalogList } from "@/components/admin/catalog-list"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { CarrierDot, StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Deals" }
export const dynamic = "force-dynamic"

const STATUSES: PublishStatus[] = ["PUBLISHED", "DRAFT", "ARCHIVED"]

export default async function DealsPage(props: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ status?: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const sp = await props.searchParams
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const status = STATUSES.includes(sp.status as PublishStatus)
    ? (sp.status as PublishStatus)
    : undefined
  const deals = await db.promotion.findMany({
    where: status ? { status } : { status: { not: "ARCHIVED" } },
    include: {
      carrier: true,
      mobilePlans: {
        select: { status: true, carrier: { select: { active: true } } },
      },
      internetPlans: {
        select: { status: true, carrier: { select: { active: true } } },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  })
  const base = `/${lang}/deals`
  const cat: Record<string, string> = {
    mobile: d.deals.categoryMobile,
    internet: d.deals.categoryInternet,
    bundle: d.deals.categoryBundle,
  }

  return (
    <PageBody>
      <PageHeader title={d.deals.title} subtitle={d.deals.subtitle} />
      <CatalogList
        newHref={`${base}/new`}
        newLabel={d.deals.add}
        featuredLabel={d.common.featured}
        orderLabel={d.common.sortOrder}
        emptyText={d.common.noData}
        filters={[
          { label: d.common.all, href: base, active: !status },
          ...STATUSES.map((s) => ({
            label: d.status[s],
            href: `${base}?status=${s}`,
            active: status === s,
          })),
        ]}
        columns={[
          d.deals.listName,
          d.plans.carrier,
          d.deals.category,
          d.deals.signup,
          d.deals.schedule,
          d.common.status,
        ]}
        rows={deals.map((p) => ({
          id: p.id,
          order: p.sortOrder,
          href: `${base}/${p.id}`,
          title: pick(p.titleEn, p.titleZh, lang),
          subtitle: p.subtitleEn
            ? pick(p.subtitleEn, p.subtitleZh, lang)
            : undefined,
          featured: p.featured,
          cells: [
            p.carrier ? (
              <CarrierDot
                key="c"
                color={p.carrier.brandColor}
                name={pick(p.carrier.name, p.carrier.nameZh, lang)}
              />
            ) : (
              <span key="c" className="text-muted-foreground">
                {d.deals.allCarriers}
              </span>
            ),
            cat[p.category] ?? p.category,
            (() => {
              const linked = [...p.mobilePlans, ...p.internetPlans]
              if (linked.length === 0)
                return (
                  <span key="m" className="text-muted-foreground">
                    {d.deals.standalone}
                  </span>
                )
              const live = linked.filter(
                (x) => x.status === "PUBLISHED" && x.carrier.active
              ).length
              return live > 0 ? (
                <span key="m" className="whitespace-nowrap">
                  {d.deals.linkedPlans.replace("{n}", String(live))}
                </span>
              ) : (
                <span
                  key="m"
                  className="whitespace-nowrap text-amber-700 dark:text-amber-400"
                >
                  {d.deals.linkedNone}
                </span>
              )
            })(),
            <span
              key="t"
              className="whitespace-nowrap text-xs text-muted-foreground"
            >
              {p.startsAt || p.endsAt
                ? `${dateOnly(p.startsAt, lang)} – ${dateOnly(p.endsAt, lang)}`
                : "—"}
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

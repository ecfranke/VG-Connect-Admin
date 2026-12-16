import Link from "next/link"
import { ChevronLeft } from "lucide-react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN, agencyCarrierIds } from "@/lib/access"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { NewLinkForm } from "../_components/new-link-form"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "New Customer Link" }
export const dynamic = "force-dynamic"

export default async function NewLinkPage(props: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ replaces?: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const sp = await props.searchParams
  const d = await getDictionary(lang)
  const me = await guard(CAN.placeOrders)
  if (!me) return <Forbidden locale={lang} />

  // Agencies only see the carriers they may sell
  const carrierIds = me.agency ? await agencyCarrierIds(me.agency) : null
  const where = {
    status: "PUBLISHED" as const,
    ...(carrierIds ? { carrierId: { in: carrierIds } } : {}),
  }
  const order = [{ sortOrder: "asc" as const }, { price: "asc" as const }]
  const [mobile, internet, returned] = await Promise.all([
    db.mobilePlan.findMany({
      where,
      include: { carrier: true },
      orderBy: order,
    }),
    db.internetPlan.findMany({
      where,
      include: { carrier: true },
      orderBy: order,
    }),
    // Filling in a returned order again: only whoever placed it
    sp.replaces && /^[0-9a-f-]{36}$/i.test(sp.replaces)
      ? db.inquiry.findFirst({
          where: {
            id: sp.replaces,
            status: "RETURNED",
            agencyId: me.agencyId ?? null,
          },
        })
      : null,
  ])
  const canSend = !me.agency || me.agency.canSendLinks
  const label = (p: {
    titleEn: string
    titleZh: string | null
    carrier: { name: string; nameZh: string | null }
  }) =>
    `${(lang === "zh" && p.carrier.nameZh) || p.carrier.name} · ${(lang === "zh" && p.titleZh) || p.titleEn}`

  return (
    <PageBody>
      <PageHeader
        title={returned ? d.links.replaceTitle : d.links.new}
        subtitle={
          returned
            ? d.links.replaceSubtitle.replace("{ref}", returned.reference)
            : canSend
              ? d.links.newSubtitle
              : d.links.newSubtitleEntry
        }
        back={
          <Link
            href={`/${lang}/links`}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="me-1 size-4 rtl:rotate-180" aria-hidden />
            {d.links.title}
          </Link>
        }
      />
      {returned?.returnReason && (
        <p
          role="status"
          className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm whitespace-pre-wrap dark:border-orange-900 dark:bg-orange-950"
        >
          <span className="font-medium">{d.orders.returnReason}</span>
          {"\n"}
          {returned.returnReason}
        </p>
      )}
      <NewLinkForm
        lang={lang}
        canSend={canSend}
        replacesId={returned?.id}
        initial={
          returned
            ? {
                type: returned.type === "INTERNET" ? "INTERNET" : "MOBILE",
                planId: returned.planId ?? "",
                firstName: returned.firstName,
                lastName: returned.lastName,
                phone: returned.phone,
                email: returned.email ?? "",
              }
            : undefined
        }
        t={{ ...d.links, common: d.common, billing: d.billing }}
        plans={{
          MOBILE: mobile.map((p) => ({
            id: p.id,
            label: label(p),
            billing: p.billing,
          })),
          INTERNET: internet.map((p) => ({
            id: p.id,
            label: label(p),
            billing: p.billing,
          })),
        }}
      />
    </PageBody>
  )
}

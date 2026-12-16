import Link from "next/link"
import { ChevronLeft } from "lucide-react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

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
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard())) return <Forbidden locale={lang} />

  const order = [{ sortOrder: "asc" as const }, { price: "asc" as const }]
  const [mobile, internet] = await Promise.all([
    db.mobilePlan.findMany({
      where: { status: "PUBLISHED" },
      include: { carrier: true },
      orderBy: order,
    }),
    db.internetPlan.findMany({
      where: { status: "PUBLISHED" },
      include: { carrier: true },
      orderBy: order,
    }),
  ])
  const label = (p: {
    titleEn: string
    titleZh: string | null
    carrier: { name: string; nameZh: string | null }
  }) =>
    `${(lang === "zh" && p.carrier.nameZh) || p.carrier.name} · ${(lang === "zh" && p.titleZh) || p.titleEn}`

  return (
    <PageBody>
      <PageHeader
        title={d.links.new}
        subtitle={d.links.newSubtitle}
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
      <NewLinkForm
        lang={lang}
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

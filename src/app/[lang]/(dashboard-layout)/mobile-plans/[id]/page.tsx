import { notFound } from "next/navigation"

import type { MobilePlanInput } from "@/schemas/catalog-schema"
import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { MobilePlanForm } from "../_components/mobile-plan-form"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Mobile Plan" }
export const dynamic = "force-dynamic"

/** Handles both /mobile-plans/new and /mobile-plans/<id> */
export default async function MobilePlanEditPage(props: {
  params: Promise<{ lang: string; id: string }>
}) {
  const { id } = await props.params
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const isNew = id === "new"
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const [plan, carriers] = await Promise.all([
    isNew ? null : db.mobilePlan.findUnique({ where: { id } }),
    db.carrier.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ])
  if (!isNew && !plan) notFound()

  const initial: MobilePlanInput | undefined = plan
    ? {
        carrierId: plan.carrierId,
        titleEn: plan.titleEn,
        titleZh: plan.titleZh ?? "",
        dataEn: plan.dataEn,
        dataZh: plan.dataZh ?? "",
        network: plan.network as MobilePlanInput["network"],
        paymentOption: plan.paymentOption,
        billing: plan.billing,
        price: String(plan.price) as never,
        promoPrice:
          plan.promoPrice != null ? (String(plan.promoPrice) as never) : "",
        promoMonths: plan.promoMonths ?? "",
        simFee: plan.simFee != null ? (String(plan.simFee) as never) : "",
        esimFee: plan.esimFee != null ? (String(plan.esimFee) as never) : "",
        contractMonths: plan.contractMonths ?? "",
        featuresEn: plan.featuresEn.join("\n"),
        featuresZh: plan.featuresZh.join("\n"),
        badgeEn: plan.badgeEn ?? "",
        badgeZh: plan.badgeZh ?? "",
        finePrintEn: plan.finePrintEn ?? "",
        finePrintZh: plan.finePrintZh ?? "",
        featured: plan.featured,
        status: plan.status,
        sortOrder: plan.sortOrder,
      }
    : undefined

  return (
    <PageBody>
      <MobilePlanForm
        lang={lang}
        id={plan?.id}
        initial={initial}
        carriers={carriers.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.brandColor,
          active: c.active,
        }))}
        d={{
          plans: d.plans,
          common: d.common,
          status: d.status,
          paymentOption: d.paymentOption,
          billing: d.billing,
        }}
      />
    </PageBody>
  )
}

import type { HomeCopy, HomeCopyKey } from "@/data/home-copy"
import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { HOME_COPY_KEYS } from "@/data/home-copy"

import { getDictionary } from "@/lib/get-dictionary"
import { OWNER_ONLY, guard } from "@/lib/guard"
import { customerSiteUrl } from "@/lib/links"
import { db } from "@/lib/prisma"

import { HomeCopyForm } from "./_components/home-copy-form"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Site Copy" }
export const dynamic = "force-dynamic"

/** 官网文案: the website home page's marketing texts (super admin) */
export default async function SiteCopyPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(OWNER_ONLY)
  if (!me) return <Forbidden locale={lang} />

  const s = await db.siteSetting.findUnique({
    where: { id: "site" },
    select: { homeCopy: true },
  })
  const saved = (s?.homeCopy ?? {}) as HomeCopy
  const fill = (o?: Partial<Record<HomeCopyKey, string>>) =>
    Object.fromEntries(HOME_COPY_KEYS.map((k) => [k, o?.[k] ?? ""])) as Record<
      HomeCopyKey,
      string
    >
  // The public address people open — not PUBLIC_SITE_URL, which is the
  // admin's own route to the website (often 127.0.0.1) for refreshing it
  const site = customerSiteUrl()

  return (
    <PageBody>
      <PageHeader title={d.siteCopy.title} subtitle={d.siteCopy.subtitle} />
      <HomeCopyForm
        t={{ ...d.siteCopy, saved: d.common.saved, error: d.common.error }}
        initial={{ zh: fill(saved.zh), en: fill(saved.en) }}
        siteUrl={site ? `${site}/${lang}` : undefined}
      />
    </PageBody>
  )
}

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { SettingsForm } from "./_components/settings-form"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Site Settings" }
export const dynamic = "force-dynamic"

export default async function SettingsPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const s = await db.siteSetting.findUnique({ where: { id: "site" } })

  return (
    <PageBody>
      <PageHeader title={d.settings.title} subtitle={d.settings.subtitle} />
      <SettingsForm
        t={{ ...d.settings, common: d.common }}
        initial={{
          storeNameEn: s?.storeNameEn ?? "VG Connect",
          storeNameZh: s?.storeNameZh ?? "VG Connect",
          taglineEn: s?.taglineEn ?? "",
          taglineZh: s?.taglineZh ?? "",
          phone: s?.phone ?? "",
          email: s?.email ?? "",
          disclaimerEn: s?.disclaimerEn ?? "",
          disclaimerZh: s?.disclaimerZh ?? "",
        }}
      />
    </PageBody>
  )
}

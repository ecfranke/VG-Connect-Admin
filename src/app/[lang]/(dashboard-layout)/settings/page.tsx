import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
import { DEFAULT_LINK_TERMS } from "@/lib/link-terms"
import { db } from "@/lib/prisma"

import { EmailSettingsForm } from "./_components/email-settings-form"
import { LinkTermsForm } from "./_components/link-terms-form"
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
  const me = await guard(EDITOR_ROLES)
  if (!me) return <Forbidden locale={lang} />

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
      {/* Customer-link terms and email: owner only */}
      {me.role === "OWNER" && (
        <>
          <LinkTermsForm
            t={{ ...d.linkSettings, common: d.common }}
            initial={{
              linkTermsZh: s?.linkTermsZh ?? "",
              linkTermsEn: s?.linkTermsEn ?? "",
            }}
            defaults={{
              linkTermsZh: DEFAULT_LINK_TERMS.zh,
              linkTermsEn: DEFAULT_LINK_TERMS.en,
            }}
          />
          <EmailSettingsForm
            t={{ ...d.linkSettings, common: d.common }}
            hasPassword={Boolean(s?.smtpPassEnc)}
            ownerEmail={me.email}
            initial={{
              smtpProvider:
                (s?.smtpProvider as "GMAIL" | "M365" | "CUSTOM" | null) ??
                "OFF",
              smtpHost: s?.smtpHost ?? "",
              smtpPort: s?.smtpPort ?? "",
              smtpSecure: s?.smtpSecure ?? false,
              smtpUser: s?.smtpUser ?? "",
              smtpPass: "",
              smtpFromName: s?.smtpFromName ?? "",
              smtpFrom: s?.smtpFrom ?? "",
            }}
          />
        </>
      )}
    </PageBody>
  )
}

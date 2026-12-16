import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { getDictionary } from "@/lib/get-dictionary"
import { OWNER_ONLY, guard } from "@/lib/guard"
import { getSecuritySettings } from "@/lib/login-security"
import { relyingParty } from "@/lib/webauthn"

import { SecurityForm } from "./_components/security-form"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Security" }
export const dynamic = "force-dynamic"

export default async function SecurityPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(OWNER_ONLY))) return <Forbidden locale={lang} />

  const s = await getSecuritySettings()

  return (
    <PageBody>
      <PageHeader title={d.security.title} subtitle={d.security.subtitle} />
      <SecurityForm
        t={{ ...d.security, common: d.common }}
        passkeyReady={relyingParty().secure}
        behindProxy={process.env.ADMIN_TRUST_PROXY === "true"}
        initial={{
          ipLoginLimitEnabled: s.ipLoginLimitEnabled,
          twoFactorEnabled: s.twoFactorEnabled,
          totpEnabled: s.totpEnabled,
          passkeyEnabled: s.passkeyEnabled,
          requireOwner: s.requireOwner,
          requireStaff: s.requireStaff,
          requireAgency: s.requireAgency,
          requireProcessor: s.requireProcessor,
        }}
      />
    </PageBody>
  )
}

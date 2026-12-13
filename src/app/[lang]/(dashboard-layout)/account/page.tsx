import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { dateTime } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import {
  allowedMethods,
  getSecuritySettings,
  roleRequires2fa,
} from "@/lib/login-security"
import { db } from "@/lib/prisma"

import { AccountMethods } from "./_components/account-methods"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "My Account" }
export const dynamic = "force-dynamic"

export default async function AccountPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard()
  if (!me) return <Forbidden locale={lang} />

  const [settings, user] = await Promise.all([
    getSecuritySettings(),
    db.user.findUniqueOrThrow({
      where: { id: me.id },
      select: {
        name: true,
        email: true,
        role: true,
        totpEnabledAt: true,
        passkeys: {
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true, createdAt: true, lastUsedAt: true },
        },
      },
    }),
  ])
  const methods = allowedMethods(settings)

  return (
    <PageBody>
      <PageHeader title={d.account.title} subtitle={d.account.subtitle} />
      <AccountMethods
        t={{ ...d.account, auth: d.auth, common: d.common }}
        profile={{
          name: user.name,
          email: user.email,
          role: d.role[user.role],
        }}
        twoFactorOn={settings.twoFactorEnabled}
        required={roleRequires2fa(settings, user.role)}
        allowed={methods}
        totpEnabled={Boolean(user.totpEnabledAt)}
        passkeys={user.passkeys.map((p) => ({
          id: p.id,
          name: p.name,
          created: dateTime(p.createdAt, lang),
          lastUsed: p.lastUsedAt ? dateTime(p.lastUsedAt, lang) : null,
        }))}
      />
    </PageBody>
  )
}

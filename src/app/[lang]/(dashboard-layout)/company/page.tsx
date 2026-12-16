import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN } from "@/lib/access"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmailSettingsForm } from "../settings/_components/email-settings-form"
import { AddUserDialog } from "../users/_components/user-dialogs"
import { UserTable, userSelect } from "../users/_components/user-table"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "My Company" }
export const dynamic = "force-dynamic"

/** 代理公司管理员: own company's reps, mailbox, and what we allow */
export default async function CompanyPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(CAN.manageOwnAgency)
  if (!me?.agencyId) return <Forbidden locale={lang} />

  const agency = await db.agency.findUniqueOrThrow({
    where: { id: me.agencyId },
    include: {
      carriers: { select: { name: true }, orderBy: { sortOrder: "asc" } },
      users: {
        where: { deletedAt: null },
        select: userSelect,
        orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      },
    },
  })
  const t = d.agencies
  const yesNo = (on: boolean) => (on ? d.common.yes : d.common.no)

  return (
    <PageBody>
      <PageHeader title={agency.name} subtitle={t.companySubtitle} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t.accountsTitle}</h2>
        <AddUserDialog
          t={{ ...d.users, common: d.common, roles: d.role }}
          roles={["AGENCY_MEMBER"]}
          title={d.users.addMember}
        />
      </div>
      <UserTable
        users={agency.users}
        me={me}
        d={d}
        lang={lang}
        showCompany={false}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <EmailSettingsForm
          t={{ ...d.linkSettings, common: d.common }}
          hasPassword={Boolean(agency.smtpPassEnc)}
          ownerEmail={me.email}
          initial={{
            smtpProvider:
              (agency.smtpProvider as "GMAIL" | "M365" | "CUSTOM" | null) ??
              "OFF",
            smtpHost: agency.smtpHost ?? "",
            smtpPort: agency.smtpPort ?? "",
            smtpSecure: agency.smtpSecure,
            smtpUser: agency.smtpUser ?? "",
            smtpPass: "",
            smtpFromName: agency.smtpFromName ?? "",
            smtpFrom: agency.smtpFrom ?? "",
          }}
        />
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">{t.permissions}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <p className="text-muted-foreground">{t.permissionsByUs}</p>
            <dl className="grid gap-2">
              {(
                [
                  [
                    t.carriers,
                    agency.allCarriers
                      ? t.allCarriers
                      : agency.carriers.map((c) => c.name).join(", ") || "—",
                  ],
                  [t.canSendLinks, yesNo(agency.canSendLinks)],
                  [t.canSeeResultNumbers, yesNo(agency.canSeeResultNumbers)],
                  [t.canUseOurMailer, yesNo(agency.canUseOurMailer)],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} className="grid gap-0.5">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
    </PageBody>
  )
}

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN, can } from "@/lib/access"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { hasSmtp } from "@/lib/mailer"
import { db } from "@/lib/prisma"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AddUserDialog } from "../../users/_components/user-dialogs"
import { UserTable, userSelect } from "../../users/_components/user-table"
import { AgencyBasics, AgencyPermissions } from "../_components/agency-forms"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Agency" }
export const dynamic = "force-dynamic"

export default async function AgencyPage(props: {
  params: Promise<{ lang: string; id: string }>
}) {
  const { lang: l, id } = await props.params
  const lang = l as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(CAN.editAgencyPermissions)
  if (!me) return <Forbidden locale={lang} />
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  // Rename / disable / add accounts: super admin only
  const owner = can(me.role, "manageAgencies")

  const [agency, carriers] = await Promise.all([
    db.agency.findUnique({
      where: { id },
      include: {
        carriers: { select: { id: true } },
        users: {
          where: { deletedAt: null },
          select: userSelect,
          orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
        },
        _count: { select: { inquiries: true } },
      },
    }),
    db.carrier.findMany({
      select: { id: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
  ])
  if (!agency) notFound()
  const agencies = owner
    ? await db.agency.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : undefined
  const t = {
    ...d.agencies,
    saved: d.common.saved,
    error: d.common.error,
    save: d.common.save,
  }

  return (
    <PageBody>
      <PageHeader
        back={
          <Link
            href={`/${lang}/agencies`}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="me-1 size-4 rtl:rotate-180" aria-hidden />
            {d.agencies.title}
          </Link>
        }
        title={agency.name}
        subtitle={d.agencies.orders.replace(
          "{n}",
          String(agency._count.inquiries)
        )}
        actions={
          <StatusBadge
            status={agency.active ? "ACTIVE" : "INACTIVE"}
            label={agency.active ? d.common.active : d.common.inactive}
          />
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {d.agencies.permissions}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AgencyPermissions
              id={agency.id}
              carriers={carriers}
              t={t}
              initial={{
                allCarriers: agency.allCarriers,
                carrierIds: agency.carriers.map((c) => c.id),
                canSendLinks: agency.canSendLinks,
                canSeeResultNumbers: agency.canSeeResultNumbers,
                canUseOurMailer: agency.canUseOurMailer,
              }}
            />
          </CardContent>
        </Card>
        <div className="grid h-fit gap-4">
          {owner && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{d.agencies.basics}</CardTitle>
              </CardHeader>
              <CardContent>
                <AgencyBasics
                  id={agency.id}
                  name={agency.name}
                  active={agency.active}
                  t={t}
                />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{d.agencies.mailbox}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {hasSmtp(agency)
                ? d.agencies.mailboxOwn.replace(
                    "{address}",
                    agency.smtpFrom || agency.smtpUser || ""
                  )
                : agency.canUseOurMailer
                  ? d.agencies.mailboxOurs
                  : d.agencies.mailboxNone}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{d.agencies.accountsTitle}</h2>
        {owner && (
          <AddUserDialog
            t={{ ...d.users, common: d.common, roles: d.role }}
            roles={["AGENCY_ADMIN", "AGENCY_MEMBER"]}
            agencyId={agency.id}
            title={d.users.addAgencyUser}
          />
        )}
      </div>
      <UserTable
        users={agency.users}
        me={me}
        d={d}
        lang={lang}
        carriers={owner ? carriers : undefined}
        agencies={agencies}
        showCompany={false}
      />
    </PageBody>
  )
}

import Link from "next/link"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN, can } from "@/lib/access"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { NewAgencyDialog } from "./_components/agency-forms"
import { Forbidden } from "@/components/admin/forbidden"
import { MobileList } from "@/components/admin/mobile-list"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Agencies" }
export const dynamic = "force-dynamic"

/** 代理公司: our sub-agents */
export default async function AgenciesPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(CAN.editAgencyPermissions)
  if (!me) return <Forbidden locale={lang} />
  const t = d.agencies

  const agencies = await db.agency.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { users: true, inquiries: true, carriers: true } },
    },
  })
  const carriersOf = (a: (typeof agencies)[number]) =>
    a.allCarriers
      ? t.allCarriers
      : t.carrierCount.replace("{n}", String(a._count.carriers))
  const status = (active: boolean) => (
    <StatusBadge
      status={active ? "ACTIVE" : "INACTIVE"}
      label={active ? d.common.active : d.common.inactive}
    />
  )

  return (
    <PageBody>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          can(me.role, "createAgencies") && (
            <NewAgencyDialog
              lang={lang}
              t={{
                // Agency labels win over the shared account labels
                ...d.users,
                ...t,
                saved: d.common.saved,
                error: d.common.error,
                cancel: d.common.cancel,
                create: d.common.create,
              }}
            />
          )
        }
      />
      <Card className="overflow-hidden">
        {agencies.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <>
            <MobileList
              items={agencies.map((a) => ({
                id: a.id,
                href: `/${lang}/agencies/${a.id}`,
                title: a.name,
                trailing: status(a.active),
                meta: [
                  carriersOf(a),
                  t.accounts.replace("{n}", String(a._count.users)),
                  t.orders.replace("{n}", String(a._count.inquiries)),
                ],
              }))}
            />
            <div className="max-md:hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="ps-6">{t.name}</TableHead>
                    <TableHead>{t.carriers}</TableHead>
                    <TableHead>{t.permissions}</TableHead>
                    <TableHead className="text-end">{t.accountsCol}</TableHead>
                    <TableHead className="text-end">{t.ordersCol}</TableHead>
                    <TableHead className="pe-6">{d.common.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agencies.map((a) => (
                    <TableRow key={a.id} className="relative">
                      <TableCell className="ps-6">
                        <Link
                          href={`/${lang}/agencies/${a.id}`}
                          className="font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                        >
                          {a.name}
                        </Link>
                      </TableCell>
                      <TableCell>{carriersOf(a)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {[
                          a.canSendLinks ? t.linksOn : t.linksOff,
                          a.canSeeResultNumbers ? t.numbersOn : null,
                          a.canUseOurMailer ? t.mailerOn : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {a._count.users}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {a._count.inquiries}
                      </TableCell>
                      <TableCell className="pe-6">{status(a.active)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </Card>
    </PageBody>
  )
}

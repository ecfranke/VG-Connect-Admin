import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { dateTime } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { EDITOR_ROLES, guard } from "@/lib/guard"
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
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Activity Log" }
export const dynamic = "force-dynamic"

export default async function AuditLogPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const logs = await db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { name: true } } },
  })

  return (
    <PageBody>
      <PageHeader title={d.audit.title} subtitle={d.audit.subtitle} />
      <Card className="overflow-hidden">
        {logs.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{d.common.noData}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-6">{d.audit.when}</TableHead>
                <TableHead>{d.audit.who}</TableHead>
                <TableHead>{d.audit.action}</TableHead>
                <TableHead className="pe-6">{d.audit.item}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="ps-6 text-xs text-muted-foreground whitespace-nowrap">
                    {dateTime(l.createdAt, lang)}
                  </TableCell>
                  <TableCell>{l.user?.name ?? d.audit.system}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {l.action}
                  </TableCell>
                  <TableCell className="pe-6 text-xs">
                    {l.entity}
                    {l.entityId && (
                      <span className="ms-1.5 font-mono text-muted-foreground">
                        {l.entityId.slice(0, 12)}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </PageBody>
  )
}

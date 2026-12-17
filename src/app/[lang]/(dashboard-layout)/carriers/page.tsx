import type { LocaleType } from "@/types"
import type { Metadata } from "next"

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
import { CarrierDialog } from "./_components/carrier-dialog"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { CarrierDot, StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Carriers" }
export const dynamic = "force-dynamic"

export default async function CarriersPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const carriers = await db.carrier.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { mobilePlans: true, internetPlans: true } } },
  })

  const t = { ...d.carriers, common: d.common }

  return (
    <PageBody>
      <PageHeader
        title={d.carriers.title}
        subtitle={d.carriers.subtitle}
        actions={<CarrierDialog t={t} />}
      />
      <Card className="overflow-hidden">
        {carriers.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{d.common.noData}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16 ps-6 text-end">
                  {d.common.sortOrder}
                </TableHead>
                <TableHead>{d.carriers.name}</TableHead>
                <TableHead className="max-md:hidden">
                  {d.carriers.parentName}
                </TableHead>
                <TableHead className="max-md:hidden">
                  {d.carriers.slug}
                </TableHead>
                <TableHead className="text-end">{d.carriers.plans}</TableHead>
                <TableHead>{d.common.status}</TableHead>
                <TableHead className="pe-6 text-end">
                  <span className="sr-only">{d.common.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carriers.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="w-16 ps-6 text-end tabular-nums text-muted-foreground">
                    {c.sortOrder}
                  </TableCell>
                  <TableCell className="font-medium">
                    <CarrierDot color={c.brandColor} name={c.name} />
                    {/* Only when it adds something ("Rogers Rogers" otherwise) */}
                    {c.nameZh &&
                      c.nameZh.trim().toLowerCase() !==
                        c.name.trim().toLowerCase() && (
                        <span className="ms-2 text-muted-foreground">
                          {c.nameZh}
                        </span>
                      )}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-md:hidden">
                    {c.parentName ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono text-xs max-md:hidden">
                    {c.slug}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {c._count.mobilePlans + c._count.internetPlans}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={c.active ? "ACTIVE" : "INACTIVE"}
                      label={c.active ? d.common.active : d.common.inactive}
                    />
                  </TableCell>
                  <TableCell className="pe-6 text-end">
                    <CarrierDialog
                      t={t}
                      carrier={{
                        id: c.id,
                        name: c.name,
                        nameZh: c.nameZh ?? "",
                        slug: c.slug,
                        parentName: c.parentName ?? "",
                        brandColor: c.brandColor,
                        logoUrl: c.logoUrl ?? "",
                        simFee:
                          c.simFee != null ? (String(c.simFee) as never) : "",
                        esimFee:
                          c.esimFee != null ? (String(c.esimFee) as never) : "",
                        sortOrder: c.sortOrder,
                        active: c.active,
                      }}
                    />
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

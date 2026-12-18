import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { pick } from "@/lib/format"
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
import { StoreDialog } from "./_components/store-dialog"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Stores" }
export const dynamic = "force-dynamic"

export default async function StoresPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  if (!(await guard(EDITOR_ROLES))) return <Forbidden locale={lang} />

  const stores = await db.store.findMany({
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
  })
  const t = { ...d.stores, common: d.common }

  return (
    <PageBody>
      <PageHeader
        title={d.stores.title}
        subtitle={d.stores.subtitle}
        actions={<StoreDialog t={t} />}
      />
      <Card className="overflow-hidden">
        {stores.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{d.common.noData}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16 ps-6 text-end">
                  {d.common.sortOrder}
                </TableHead>
                <TableHead>{d.stores.listName}</TableHead>
                <TableHead className="max-md:hidden">
                  {d.stores.address}
                </TableHead>
                <TableHead className="max-md:hidden">
                  {d.stores.phone}
                </TableHead>
                <TableHead>{d.common.status}</TableHead>
                <TableHead className="pe-6 text-end">
                  <span className="sr-only">{d.common.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="w-16 ps-6 text-end tabular-nums text-muted-foreground">
                    {s.sortOrder}
                  </TableCell>
                  <TableCell className="font-medium">
                    {pick(s.nameEn, s.nameZh, lang)}
                    <div className="text-xs font-normal text-muted-foreground md:hidden">
                      {s.address}, {s.city}
                      {s.phone && <> · {s.phone}</>}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground max-md:hidden">
                    {s.address}, {s.city} {s.province} {s.postalCode}
                  </TableCell>
                  <TableCell className="whitespace-nowrap max-md:hidden">
                    {s.phone ?? "—"}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={s.active ? "ACTIVE" : "INACTIVE"}
                      label={s.active ? d.common.active : d.common.inactive}
                    />
                  </TableCell>
                  <TableCell className="pe-6 text-end">
                    <StoreDialog
                      t={t}
                      store={{
                        id: s.id,
                        nameEn: s.nameEn,
                        nameZh: s.nameZh ?? "",
                        address: s.address,
                        city: s.city,
                        province: s.province,
                        postalCode: s.postalCode ?? "",
                        phone: s.phone ?? "",
                        hoursEn: s.hoursEn ?? "",
                        hoursZh: s.hoursZh ?? "",
                        mapUrl: s.mapUrl ?? "",
                        active: s.active,
                        sortOrder: s.sortOrder,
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

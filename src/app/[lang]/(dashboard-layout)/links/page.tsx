import Link from "next/link"
import { deleteLinks } from "@/actions/links"
import { Plus } from "lucide-react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN, can, linkScope } from "@/lib/access"
import { PERSON, who } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { linkStatus } from "@/lib/links"
import { db } from "@/lib/prisma"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  BulkDeleteBar,
  DeleteOneButton,
  SelectAll,
  SelectRow,
  SelectionProvider,
} from "@/components/admin/bulk-delete"
import { Forbidden } from "@/components/admin/forbidden"
import { MobileList } from "@/components/admin/mobile-list"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Customer Links" }
export const dynamic = "force-dynamic"

export default async function LinksPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(CAN.placeOrders)
  if (!me) return <Forbidden locale={lang} />
  const t = d.links
  // Super admin: delete links (with a confirmation), one or ticked together
  const canDelete = can(me.role, "deleteLinks")
  const deleteText = { ...t.remove, error: d.common.error }

  const links = await db.inquiryLink.findMany({
    where: linkScope(me),
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      createdBy: { select: PERSON },
      inquiry: { select: { id: true, reference: true } },
    },
  })
  // Plan names in one query per plan type
  const ids = (type: string) =>
    links.filter((l) => l.type === type).map((l) => l.planId)
  const [mobile, internet] = await Promise.all([
    db.mobilePlan.findMany({
      where: { id: { in: ids("MOBILE") } },
      select: { id: true, titleEn: true, titleZh: true, carrier: true },
    }),
    db.internetPlan.findMany({
      where: { id: { in: ids("INTERNET") } },
      select: { id: true, titleEn: true, titleZh: true, carrier: true },
    }),
  ])
  const plans = new Map(
    [...mobile, ...internet].map((p) => [
      p.id,
      `${(lang === "zh" && p.carrier.nameZh) || p.carrier.name} · ${(lang === "zh" && p.titleZh) || p.titleEn}`,
    ])
  )
  const when = new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-CA", {
    timeZone: "America/Toronto",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
  const rows = links.map((l) => {
    const status = linkStatus(l)
    return {
      ...l,
      status,
      plan: plans.get(l.planId) ?? "—",
      customer: l.name || l.email || l.phone || "—",
      href: `/${lang}/links/${l.id}`,
    }
  })

  // Names a link in the confirmation: customer · plan
  const rowName = (r: (typeof rows)[number]) =>
    r.customer === "—" ? r.plan : `${r.customer} · ${r.plan}`

  return (
    <PageBody>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <Button asChild>
            <Link href={`/${lang}/links/new`}>
              <Plus className="me-2 size-4" aria-hidden />
              {t.new}
            </Link>
          </Button>
        }
      />
      <SelectionProvider>
        <Card className="overflow-hidden">
          {canDelete && <BulkDeleteBar t={deleteText} action={deleteLinks} />}
          {rows.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              {t.empty}
            </p>
          ) : (
            <>
              <MobileList
                items={rows.map((r) => ({
                  id: r.id,
                  href: r.href,
                  title: r.plan,
                  trailing: (
                    <StatusBadge status={r.status} label={t.status[r.status]} />
                  ),
                  meta: [
                    r.customer,
                    who(r.createdBy, d.users.deletedSuffix) ?? "—",
                    when.format(r.createdAt),
                  ],
                }))}
              />
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {canDelete && (
                        <TableHead className="w-10 ps-6">
                          <SelectAll
                            ids={rows.map((r) => r.id)}
                            label={t.remove.selectAll}
                          />
                        </TableHead>
                      )}
                      <TableHead className={canDelete ? "" : "ps-6"}>
                        {t.plan}
                      </TableHead>
                      <TableHead>{t.customer}</TableHead>
                      <TableHead>{t.sentBy}</TableHead>
                      <TableHead>{t.created}</TableHead>
                      <TableHead className={canDelete ? "" : "pe-6"}>
                        {t.statusLabel}
                      </TableHead>
                      {canDelete && (
                        <TableHead className="w-12 pe-6">
                          <span className="sr-only">{t.remove.delete}</span>
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id} className="relative">
                        {canDelete && (
                          <TableCell className="ps-6">
                            <SelectRow
                              id={r.id}
                              label={t.remove.selectRow.replace(
                                "{name}",
                                rowName(r)
                              )}
                            />
                          </TableCell>
                        )}
                        <TableCell
                          className={`font-medium ${canDelete ? "" : "ps-6"}`}
                        >
                          <Link
                            href={r.href}
                            className="after:absolute after:inset-0 focus-visible:outline-none"
                          >
                            {r.plan}
                          </Link>
                        </TableCell>
                        <TableCell>{r.customer}</TableCell>
                        <TableCell>
                          {who(r.createdBy, d.users.deletedSuffix) ?? "—"}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {when.format(r.createdAt)}
                        </TableCell>
                        <TableCell className={canDelete ? "" : "pe-6"}>
                          <span className="flex items-center gap-2">
                            <StatusBadge
                              status={r.status}
                              label={t.status[r.status]}
                            />
                            {r.inquiry && (
                              <span className="font-mono text-xs">
                                {r.inquiry.reference}
                              </span>
                            )}
                          </span>
                        </TableCell>
                        {canDelete && (
                          <TableCell className="pe-6 text-end">
                            <DeleteOneButton
                              variant="icon"
                              id={r.id}
                              title={t.remove.confirmOne.replace(
                                "{name}",
                                rowName(r)
                              )}
                              label={`${t.remove.delete} · ${rowName(r)}`}
                              t={deleteText}
                              action={deleteLinks}
                            />
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </Card>
      </SelectionProvider>
    </PageBody>
  )
}

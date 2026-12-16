import Link from "next/link"

import type { LocaleType } from "@/types"
import type { InquiryStatus, Prisma } from "@prisma/client"
import type { Metadata } from "next"

import { PROCESSOR_STATUSES, can, orderScope } from "@/lib/access"
import { dateTime, phone } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { db } from "@/lib/prisma"
import { purgeExpiredIdData } from "@/lib/sensitive"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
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
  SelectAll,
  SelectRow,
  SelectionProvider,
} from "./_components/delete-inquiries"
import { Forbidden } from "@/components/admin/forbidden"
import { MobileList } from "@/components/admin/mobile-list"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Inquiries" }
export const dynamic = "force-dynamic"

const ALL: InquiryStatus[] = [
  "NEW",
  "DISPATCHED",
  "PROCESSING",
  "RETURNED",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "SPAM",
]
const PAGE_SIZE = 25

export default async function InquiriesPage(props: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ status?: string; q?: string; page?: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const sp = await props.searchParams
  const d = await getDictionary(lang)
  const me = await guard()
  if (!me) return <Forbidden locale={lang} />
  const canDelete = can(me.role, "deleteOrders")
  const internal = can(me.role, "seeAllOrders")
  // Status chips each role works with
  const STATUSES: InquiryStatus[] =
    me.role === "PROCESSOR"
      ? [...PROCESSOR_STATUSES]
      : internal
        ? ALL
        : ALL.filter((s) => s !== "SPAM")
  const deleteText = {
    ...d.inquiries.remove,
    error: d.common.error,
  }
  await purgeExpiredIdData()

  const status = STATUSES.includes(sp.status as InquiryStatus)
    ? (sp.status as InquiryStatus)
    : undefined
  const q = (sp.q ?? "").trim().slice(0, 100)
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1)

  const scope = orderScope(me)
  const filters: Prisma.InquiryWhereInput = {
    ...(status ? { status } : internal ? { status: { not: "SPAM" } } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { firstName: { contains: q, mode: "insensitive" } },
            { lastName: { contains: q, mode: "insensitive" } },
            { companyName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q.replace(/\D/g, "") || q } },
            { reference: { contains: q.toUpperCase() } },
          ],
        }
      : {}),
  }
  const where: Prisma.InquiryWhereInput = { AND: [scope, filters] }

  const [rows, total, counts] = await Promise.all([
    db.inquiry.findMany({
      where,
      include: {
        agency: { select: { name: true } },
        dispatchCarrier: { select: { name: true } },
      },
      // Processors work oldest dispatched first
      orderBy:
        me.role === "PROCESSOR"
          ? [{ dispatchedAt: "asc" }]
          : { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.inquiry.count({ where }),
    db.inquiry.groupBy({ by: ["status"], where: scope, _count: true }),
  ])
  const countOf = (s: InquiryStatus) =>
    counts.find((c) => c.status === s)?._count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  /** Driver's licence and birth date disagree: staff should check the card */
  const needsCheck = (m: unknown) => {
    const c = (m as { dobCheck?: string } | null)?.dobCheck
    return c === "mismatch" || c === "format"
  }

  const href = (next: Record<string, string | undefined>) => {
    const params = new URLSearchParams()
    const merged = { status, q: q || undefined, ...next }
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v)
    const s = params.toString()
    return `/${lang}/inquiries${s ? `?${s}` : ""}`
  }

  return (
    <PageBody>
      <PageHeader
        title={d.inquiries.title}
        subtitle={
          me.role === "PROCESSOR"
            ? d.inquiries.subtitleProcessor
            : internal
              ? d.inquiries.subtitle
              : d.inquiries.subtitleAgency
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label={d.common.status} className="flex flex-wrap gap-1.5">
          <FilterChip
            href={href({ status: undefined, page: undefined })}
            active={!status}
          >
            {d.common.all}
          </FilterChip>
          {STATUSES.map((s) => (
            <FilterChip
              key={s}
              href={href({ status: s, page: undefined })}
              active={status === s}
            >
              {d.inquiryStatus[s]}
              <span className="ms-1.5 tabular-nums opacity-70">
                {countOf(s)}
              </span>
            </FilterChip>
          ))}
        </nav>
        <form className="flex gap-2" role="search">
          {status && <input type="hidden" name="status" value={status} />}
          <Input
            name="q"
            defaultValue={q}
            placeholder={d.inquiries.searchPlaceholder}
            aria-label={d.common.search}
            className="w-full lg:w-72"
          />
          <Button type="submit" variant="secondary">
            {d.common.search}
          </Button>
        </form>
      </div>

      <SelectionProvider>
        <Card className="overflow-hidden">
          {canDelete && <BulkDeleteBar t={deleteText} />}
          {rows.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              {d.common.noData}
            </p>
          ) : (
            <>
              <MobileList
                items={rows.map((r) => ({
                  id: r.id,
                  href: `/${lang}/inquiries/${r.id}`,
                  title: r.companyName
                    ? `${r.name} · ${r.companyName}`
                    : r.name,
                  trailing: (
                    <StatusBadge
                      status={r.status}
                      label={d.inquiryStatus[r.status]}
                    />
                  ),
                  meta: [
                    ...(needsCheck(r.idMasked) ? [d.idData.needsCheck] : []),
                    ...(internal ? [r.agency?.name ?? d.inquiries.direct] : []),
                    phone(r.phone),
                    r.planTitle ?? d.inquiryType[r.type],
                    dateTime(r.createdAt, lang),
                  ],
                }))}
              />
              <div className="max-md:hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {canDelete && (
                        <TableHead className="w-10 ps-6">
                          <SelectAll
                            ids={rows.map((r) => r.id)}
                            label={d.inquiries.remove.selectAll}
                          />
                        </TableHead>
                      )}
                      <TableHead className={canDelete ? "" : "ps-6"}>
                        {d.inquiries.customer}
                      </TableHead>
                      {internal && <TableHead>{d.inquiries.agency}</TableHead>}
                      <TableHead>{d.inquiries.type}</TableHead>
                      <TableHead>{d.inquiries.plan}</TableHead>
                      <TableHead>{d.common.status}</TableHead>
                      <TableHead>{d.inquiries.reference}</TableHead>
                      <TableHead className="pe-6 text-end">
                        {d.inquiries.received}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id} className="relative">
                        {canDelete && (
                          <TableCell className="w-10 ps-6">
                            <SelectRow
                              id={r.id}
                              label={`${d.inquiries.remove.selectRow} ${r.reference}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className={canDelete ? "" : "ps-6"}>
                          <Link
                            href={`/${lang}/inquiries/${r.id}`}
                            className="font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                          >
                            {r.name}
                          </Link>
                          {r.companyName && (
                            <div className="text-xs font-medium">
                              {r.companyName}
                            </div>
                          )}
                          {needsCheck(r.idMasked) && (
                            <div className="text-xs font-medium text-amber-700 dark:text-amber-300">
                              {d.idData.needsCheck}
                            </div>
                          )}
                          <div className="text-xs text-muted-foreground">
                            {phone(r.phone)}
                          </div>
                        </TableCell>
                        {internal && (
                          <TableCell
                            className={r.agency ? "" : "text-muted-foreground"}
                          >
                            {r.agency?.name ?? d.inquiries.direct}
                          </TableCell>
                        )}
                        <TableCell>{d.inquiryType[r.type]}</TableCell>
                        <TableCell className="max-w-56">
                          <div className="truncate">{r.planTitle ?? "—"}</div>
                          {(r.dispatchCarrier?.name ?? r.carrierName) && (
                            <div className="text-xs text-muted-foreground">
                              {r.dispatchCarrier?.name ?? r.carrierName}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            status={r.status}
                            label={d.inquiryStatus[r.status]}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {r.reference}
                        </TableCell>
                        <TableCell className="pe-6 text-end text-xs text-muted-foreground whitespace-nowrap">
                          {dateTime(r.createdAt, lang)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </Card>
      </SelectionProvider>

      {pages > 1 && (
        <nav
          className="flex items-center justify-end gap-2 text-sm"
          aria-label="Pagination"
        >
          <Button variant="outline" size="sm" asChild disabled={page <= 1}>
            <Link
              aria-disabled={page <= 1}
              href={href({ page: String(Math.max(1, page - 1)) })}
            >
              {d.common.previous}
            </Link>
          </Button>
          <span className="tabular-nums text-muted-foreground">
            {page} / {pages}
          </span>
          <Button variant="outline" size="sm" asChild disabled={page >= pages}>
            <Link
              aria-disabled={page >= pages}
              href={href({ page: String(Math.min(pages, page + 1)) })}
            >
              {d.common.next}
            </Link>
          </Button>
        </nav>
      )}
    </PageBody>
  )
}

function FilterChip({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-8 max-md:h-11 items-center rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-foreground bg-foreground text-background"
          : "bg-background hover:bg-accent"
      )}
    >
      {children}
    </Link>
  )
}

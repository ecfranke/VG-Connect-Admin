import Link from "next/link"

import type { Actor } from "@/lib/auth"
import type { OrderParams } from "@/lib/order-filters"
import type { LocaleType } from "@/types"
import type { InquiryStatus } from "@prisma/client"
import type { Metadata } from "next"
import type { PeopleGroup } from "./_components/order-filters"

import { INTERNAL, can } from "@/lib/access"
import { PERSON, dateTime, phone, shortTime, who } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { filterAccess, orderFilters, statusesFor } from "@/lib/order-filters"
import { db } from "@/lib/prisma"
import { purgeExpiredIdData } from "@/lib/sensitive"
import { cn } from "@/lib/utils"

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
import { ScrollActiveChip } from "./_components/active-chip"
import {
  BulkDeleteBar,
  SelectAll,
  SelectRow,
  SelectionProvider,
} from "./_components/delete-inquiries"
import { ExportButton } from "./_components/export-button"
import { OrderToolbar } from "./_components/order-filters"
import { Forbidden } from "@/components/admin/forbidden"
import { MobileList } from "@/components/admin/mobile-list"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Inquiries" }
export const dynamic = "force-dynamic"

const PAGE_SIZE = 25

export default async function InquiriesPage(props: {
  params: Promise<{ lang: string }>
  searchParams: Promise<OrderParams>
}) {
  const lang = (await props.params).lang as LocaleType
  const sp = await props.searchParams
  const d = await getDictionary(lang)
  const me = await guard()
  if (!me) return <Forbidden locale={lang} />
  const canDelete = can(me.role, "deleteOrders")
  const internal = can(me.role, "seeAllOrders")
  const STATUSES = statusesFor(me)
  const deleteText = {
    ...d.inquiries.remove,
    error: d.common.error,
  }
  await purgeExpiredIdData()

  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1)
  const f = orderFilters(me, sp)
  const { where, status } = f
  const access = filterAccess(me)
  const canExport = can(me.role, "exportOrders")
  const exportHref = `/${lang}/inquiries/export${
    Object.keys(f.params).length ? `?${new URLSearchParams(f.params)}` : ""
  }`
  const exportText = {
    label: d.inquiries.exportCsv,
    count: d.inquiries.exportCount,
    ...d.inquiries.exportMsg,
  }
  const options = await filterOptions(
    me,
    access,
    d.users.deletedSuffix,
    d.inquiries.filters.ourCompany
  )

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
    // Chip counts follow every filter except the status itself
    db.inquiry.groupBy({ by: ["status"], where: f.baseWhere, _count: true }),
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
    const merged = { ...f.params, ...next }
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
        // Phones: the export button sits next to 「筛选」 instead
        actionsClassName="max-md:hidden"
        actions={
          canExport ? (
            <ExportButton href={exportHref} count={total} t={exportText} />
          ) : undefined
        }
      />

      {/* min-w-0: the sideways-scrolling chip row must not widen the page */}
      <div className="flex min-w-0 flex-col gap-3">
        {/* Phones: one row that scrolls sideways (like the site's carrier
            filter) instead of three rows of chips */}
        <ScrollActiveChip navId="status-chips" />
        <nav
          id="status-chips"
          aria-label={d.common.status}
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden"
        >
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
      </div>

      <OrderToolbar
        t={d.inquiries.filters}
        searchText={{
          placeholder: d.inquiries.searchPlaceholder,
          label: d.common.search,
          button: d.common.search,
        }}
        lang={lang}
        access={access}
        values={f.params}
        agencies={options.agencies}
        people={options.people}
        assignees={options.assignees}
        exportButton={
          canExport ? (
            <ExportButton href={exportHref} count={total} t={exportText} />
          ) : undefined
        }
      />

      <SelectionProvider>
        <Card className="overflow-hidden">
          {canDelete && <BulkDeleteBar t={deleteText} />}
          {rows.length === 0 ? (
            f.narrowed ? (
              // Say why it's empty and offer the way back
              <div className="grid justify-items-start gap-3 p-6">
                <p className="text-sm font-medium">{d.inquiries.noMatch}</p>
                <p className="text-sm text-muted-foreground">
                  {d.inquiries.noMatchHint}
                </p>
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={href({
                      q: undefined,
                      agency: undefined,
                      placedBy: undefined,
                      assignee: undefined,
                      from: undefined,
                      to: undefined,
                      page: undefined,
                    })}
                  >
                    {d.inquiries.filters.clear}
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="p-6 text-sm text-muted-foreground">
                {d.common.noData}
              </p>
            )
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
                  ],
                  footnote: (
                    <time
                      dateTime={r.createdAt.toISOString()}
                      title={dateTime(r.createdAt, lang)}
                    >
                      {shortTime(r.createdAt, lang)}
                    </time>
                  ),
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
                          <time
                            dateTime={r.createdAt.toISOString()}
                            title={dateTime(r.createdAt, lang)}
                          >
                            {shortTime(r.createdAt, lang)}
                          </time>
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
        "inline-flex h-8 max-md:h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-foreground bg-foreground text-background"
          : "bg-background hover:bg-accent"
      )}
    >
      {children}
    </Link>
  )
}

/**
 * Choices for the filter bar. 下单人: our people, then each agency's (an
 * agency admin sees only their own); deleted accounts only if they placed
 * orders. 负责人: our people who can be assigned.
 */
async function filterOptions(
  me: Actor,
  access: ReturnType<typeof filterAccess>,
  deletedSuffix: string,
  ourCompany: string
) {
  const agencies = access.agency
    ? (
        await db.agency.findMany({
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      ).map((a) => ({ id: a.id, name: a.name ?? "—" }))
    : []
  const users = access.placedBy
    ? await db.user.findMany({
        where: {
          ...(access.agency
            ? { role: { in: [...INTERNAL, "AGENCY_ADMIN", "AGENCY_MEMBER"] } }
            : { agencyId: me.agencyId ?? "__none__" }),
          OR: [{ deletedAt: null }, { placedInquiries: { some: {} } }],
        },
        select: { id: true, agencyId: true, ...PERSON },
        orderBy: { name: "asc" },
      })
    : []
  const people: PeopleGroup[] = []
  const add = (agencyId: string | null, label: string) => {
    const list = users.filter((u) => u.agencyId === agencyId)
    if (list.length)
      people.push({
        agencyId,
        label,
        people: list.map((u) => ({
          id: u.id,
          name: who(u, deletedSuffix) ?? "—",
        })),
      })
  }
  if (access.agency) {
    add(null, ourCompany)
    for (const a of agencies) add(a.id, a.name)
  } else if (me.agencyId) add(me.agencyId, "")
  const assignees = access.assignee
    ? (
        await db.user.findMany({
          where: { role: { in: INTERNAL }, deletedAt: null, active: true },
          select: { id: true, ...PERSON },
          orderBy: { name: "asc" },
        })
      ).map((u) => ({ id: u.id, name: who(u, deletedSuffix) ?? "—" }))
    : []
  return { agencies, people, assignees }
}

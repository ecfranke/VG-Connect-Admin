import Link from "next/link"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { PERSON, dateTime, pick, shortTime, who } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { OWNER_ONLY, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"
import { cn } from "@/lib/utils"

import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PersonFilter } from "./_components/person-filter"
import { Forbidden } from "@/components/admin/forbidden"
import { MobileList } from "@/components/admin/mobile-list"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Activity Log" }
export const dynamic = "force-dynamic"

/** Old rows store the delete kind in lower case ("mobile") — normalise */
const ENTITY_ALIASES: Record<string, string> = {
  mobile: "MobilePlan",
  internet: "InternetPlan",
  promotion: "Promotion",
  store: "Store",
}

/** The "Type" filter: each choice covers one or more entities */
const GROUPS = {
  inquiries: ["Inquiry", "InquiryLink"],
  plans: ["MobilePlan", "InternetPlan", "mobile", "internet"],
  deals: ["Promotion", "promotion"],
  carriers: ["Carrier"],
  stores: ["Store", "store"],
  accounts: ["User", "Agency", "SecuritySetting"],
  settings: ["SiteSetting"],
} as const
type Group = keyof typeof GROUPS

export default async function AuditLogPage(props: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ type?: string; user?: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const sp = await props.searchParams
  const d = await getDictionary(lang)
  if (!(await guard(OWNER_ONLY))) return <Forbidden locale={lang} />

  const group = (sp.type && sp.type in GROUPS ? sp.type : undefined) as
    | Group
    | undefined
  const people = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  })
  const person = people.some((p) => p.id === sp.user) ? sp.user : undefined

  const logs = await db.auditLog.findMany({
    where: {
      ...(group ? { entity: { in: [...GROUPS[group]] } } : {}),
      ...(person ? { userId: person } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: PERSON } },
  })

  // Look up the names of everything the rows point at, in one go per table
  const ids = (entity: string) =>
    logs
      .filter((l) => (ENTITY_ALIASES[l.entity] ?? l.entity) === entity)
      .map((l) => l.entityId)
      .filter((x): x is string => !!x)
  const [users, carriers, mobile, internet, deals, stores, inquiries] =
    await Promise.all([
      db.user.findMany({
        where: { id: { in: ids("User") } },
        select: { id: true, name: true },
      }),
      db.carrier.findMany({
        where: { id: { in: ids("Carrier") } },
        select: { id: true, name: true },
      }),
      db.mobilePlan.findMany({
        where: { id: { in: ids("MobilePlan") } },
        select: { id: true, titleEn: true, titleZh: true },
      }),
      db.internetPlan.findMany({
        where: { id: { in: ids("InternetPlan") } },
        select: { id: true, titleEn: true, titleZh: true },
      }),
      db.promotion.findMany({
        where: { id: { in: ids("Promotion") } },
        select: { id: true, titleEn: true, titleZh: true },
      }),
      db.store.findMany({
        where: { id: { in: ids("Store") } },
        select: { id: true, nameEn: true, nameZh: true },
      }),
      db.inquiry.findMany({
        where: {
          OR: [
            { id: { in: ids("Inquiry") } },
            { reference: { in: ids("Inquiry") } },
          ],
        },
        select: { id: true, reference: true, name: true },
      }),
    ])

  const base = `/${lang}`
  const names = new Map<string, { label: string; href?: string }>()
  users.forEach((u) =>
    names.set(u.id, { label: u.name, href: `${base}/users` })
  )
  carriers.forEach((c) =>
    names.set(c.id, { label: c.name, href: `${base}/carriers` })
  )
  mobile.forEach((p) =>
    names.set(p.id, {
      label: pick(p.titleEn, p.titleZh, lang),
      href: `${base}/mobile-plans/${p.id}`,
    })
  )
  internet.forEach((p) =>
    names.set(p.id, {
      label: pick(p.titleEn, p.titleZh, lang),
      href: `${base}/internet-plans/${p.id}`,
    })
  )
  deals.forEach((p) =>
    names.set(p.id, {
      label: pick(p.titleEn, p.titleZh, lang),
      href: `${base}/deals/${p.id}`,
    })
  )
  stores.forEach((s) =>
    names.set(s.id, {
      label: pick(s.nameEn, s.nameZh, lang),
      href: `${base}/stores`,
    })
  )
  inquiries.forEach((q) => {
    const v = {
      label: `${q.name} · ${q.reference}`,
      href: `${base}/inquiries/${q.id}`,
    }
    names.set(q.id, v)
    names.set(q.reference, v)
  })

  const actionLabel = (a: string) =>
    (d.audit.actions as Record<string, string>)[a] ?? a
  const entityLabel = (e: string) =>
    (d.audit.entities as Record<string, string>)[ENTITY_ALIASES[e] ?? e] ?? e

  /** What the row is about: the item's current name, else what the log saved */
  const item = (l: (typeof logs)[number]) => {
    const entity = ENTITY_ALIASES[l.entity] ?? l.entity
    if (entity === "SiteSetting")
      return { label: d.audit.entities.SiteSetting, href: `${base}/settings` }
    if (entity === "SecuritySetting")
      return {
        label: d.audit.entities.SecuritySetting,
        href: `${base}/security`,
      }
    if (l.action === "purge_sensitive") {
      const n = (l.detail as { count?: number } | null)?.count ?? 0
      return { label: d.audit.purged.replace("{n}", String(n)) }
    }
    const found = l.entityId ? names.get(l.entityId) : undefined
    if (found) return found
    const saved = l.detail as { name?: string; title?: string } | null
    const label = saved?.name ?? saved?.title
    return { label: label ? `${label}（${d.audit.deleted}）` : d.audit.deleted }
  }

  const href = (next: { type?: string; user?: string }) => {
    const params = new URLSearchParams()
    const merged = { type: group, user: person, ...next }
    if (merged.type) params.set("type", merged.type)
    if (merged.user) params.set("user", merged.user)
    const s = params.toString()
    return `${base}/audit-log${s ? `?${s}` : ""}`
  }

  const rows = logs.map((l) => ({
    log: l,
    who: who(l.user, d.users.deletedSuffix) ?? d.audit.system,
    what: actionLabel(l.action),
    kind: entityLabel(l.entity),
    item: item(l),
  }))

  return (
    <PageBody>
      <PageHeader title={d.audit.title} subtitle={d.audit.subtitle} />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label={d.audit.type} className="flex flex-wrap gap-1.5">
          <Chip href={href({ type: undefined })} active={!group}>
            {d.common.all}
          </Chip>
          {(Object.keys(GROUPS) as Group[]).map((g) => (
            <Chip key={g} href={href({ type: g })} active={group === g}>
              {d.audit.groups[g]}
            </Chip>
          ))}
        </nav>
        <PersonFilter
          label={d.audit.who}
          allLabel={d.audit.everyone}
          value={person ?? ""}
          people={people}
          hrefFor={Object.fromEntries([
            ["", href({ user: "" })],
            ...people.map((p) => [p.id, href({ user: p.id })]),
          ])}
        />
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{d.common.noData}</p>
        ) : (
          <>
            <MobileList
              items={rows.map((r) => ({
                id: r.log.id,
                href: r.item.href ?? href({}),
                title: `${r.what} · ${r.item.label}`,
                meta: [r.who, r.kind, shortTime(r.log.createdAt, lang)],
              }))}
            />
            <div className="max-md:hidden">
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
                  {rows.map((r) => (
                    <TableRow key={r.log.id}>
                      <TableCell
                        className="ps-6 text-xs whitespace-nowrap text-muted-foreground"
                        title={dateTime(r.log.createdAt, lang)}
                      >
                        {shortTime(r.log.createdAt, lang)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {r.who}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "whitespace-nowrap",
                          /failed|reset_2fa|delete|deactivate|removed/.test(
                            r.log.action
                          ) && "text-destructive"
                        )}
                      >
                        {r.what}
                      </TableCell>
                      <TableCell className="pe-6">
                        <span className="me-2 text-xs text-muted-foreground">
                          {r.kind}
                        </span>
                        {r.item.href ? (
                          <Link href={r.item.href} className="hover:underline">
                            {r.item.label}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">
                            {r.item.label}
                          </span>
                        )}
                      </TableCell>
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

function Chip({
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

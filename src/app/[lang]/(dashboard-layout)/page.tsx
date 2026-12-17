import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowRight } from "lucide-react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { can } from "@/lib/access"
import { dateTime, phone, shortTime } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { db } from "@/lib/prisma"
import { purgeExpiredIdData } from "@/lib/sensitive"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { InquiriesChart } from "./_components/inquiries-chart-lazy"
import { MobileList } from "@/components/admin/mobile-list"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Dashboard" }
export const dynamic = "force-dynamic"

const DAY = 24 * 60 * 60 * 1000

export default async function DashboardPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard()
  // Agencies and processors start at their own order list
  if (me && !can(me.role, "seeAllOrders")) redirect(`/${lang}/inquiries`)
  await purgeExpiredIdData()

  const now = new Date()
  const since14 = new Date(now.getTime() - 13 * DAY)
  since14.setHours(0, 0, 0, 0)

  const [
    newCount,
    weekCount,
    mobileCount,
    internetCount,
    dealCount,
    recent,
    last14,
  ] = await Promise.all([
    db.inquiry.count({ where: { status: "NEW" } }),
    db.inquiry.count({
      where: {
        createdAt: { gte: new Date(now.getTime() - 7 * DAY) },
        status: { not: "SPAM" },
      },
    }),
    db.mobilePlan.count({ where: { status: "PUBLISHED" } }),
    db.internetPlan.count({ where: { status: "PUBLISHED" } }),
    db.promotion.count({
      where: {
        status: "PUBLISHED",
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
    }),
    db.inquiry.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      where: { status: { not: "SPAM" } },
    }),
    db.inquiry.findMany({
      where: { createdAt: { gte: since14 }, status: { not: "SPAM" } },
      select: { createdAt: true },
    }),
  ])

  // Bucket by local (Toronto) day
  const fmtKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
  })
  const fmtLabel = new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-CA", {
    timeZone: "America/Toronto",
    month: "short",
    day: "numeric",
  })
  const buckets = new Map<string, { label: string; count: number }>()
  for (let i = 13; i >= 0; i--) {
    const day = new Date(now.getTime() - i * DAY)
    buckets.set(fmtKey.format(day), { label: fmtLabel.format(day), count: 0 })
  }
  for (const row of last14) {
    const b = buckets.get(fmtKey.format(row.createdAt))
    if (b) b.count++
  }
  const chartData = [...buckets.values()]

  const tiles = [
    {
      label: d.dashboard.newInquiries,
      hint: d.dashboard.newInquiriesHint,
      value: newCount,
      href: "/inquiries?status=NEW",
    },
    {
      label: d.dashboard.last7Days,
      hint: d.dashboard.last7DaysHint,
      value: weekCount,
      href: "/inquiries",
    },
    {
      label: d.dashboard.publishedPlans,
      hint: d.dashboard.publishedPlansHint,
      value: mobileCount + internetCount,
      href: "/mobile-plans",
    },
    {
      label: d.dashboard.activeDeals,
      hint: d.dashboard.activeDealsHint,
      value: dealCount,
      href: "/deals",
    },
  ]

  return (
    <PageBody>
      <PageHeader title={d.dashboard.title} subtitle={d.dashboard.subtitle} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={`/${lang}${t.href}`}
            className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="h-full transition-colors group-hover:bg-accent/50">
              <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {t.label}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <p className="text-3xl font-semibold tabular-nums tracking-tight">
                  {t.value}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{d.dashboard.byDay}</CardTitle>
          </CardHeader>
          <CardContent>
            <InquiriesChart
              data={chartData}
              seriesLabel={d.navigation.inquiries}
            />
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              {d.dashboard.recentInquiries}
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/${lang}/inquiries`}>
                {d.dashboard.viewAll}
                <ArrowRight
                  className="ms-1 size-4 rtl:rotate-180"
                  aria-hidden
                />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {recent.length === 0 ? (
              <p className="px-6 pb-4 text-sm text-muted-foreground">
                {d.common.noData}
              </p>
            ) : (
              <>
                <MobileList
                  items={recent.map((q) => ({
                    id: q.id,
                    href: `/${lang}/inquiries/${q.id}`,
                    title: q.name,
                    trailing: (
                      <StatusBadge
                        status={q.status}
                        label={d.inquiryStatus[q.status]}
                      />
                    ),
                    meta: [
                      q.planTitle ?? d.inquiryType[q.type],
                      shortTime(q.createdAt, lang),
                    ],
                  }))}
                />
                <div className="max-md:hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="ps-6">
                          {d.inquiries.customer}
                        </TableHead>
                        <TableHead>{d.inquiries.plan}</TableHead>
                        <TableHead>{d.common.status}</TableHead>
                        <TableHead className="pe-6 text-end">
                          {d.inquiries.received}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recent.map((q) => (
                        <TableRow key={q.id}>
                          <TableCell className="ps-6">
                            <Link
                              href={`/${lang}/inquiries/${q.id}`}
                              className="font-medium hover:underline"
                            >
                              {q.name}
                            </Link>
                            <div className="text-xs text-muted-foreground">
                              {phone(q.phone)}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-48 truncate">
                            {q.planTitle ?? d.inquiryType[q.type]}
                            {q.carrierName && (
                              <div className="text-xs text-muted-foreground">
                                {q.carrierName}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusBadge
                              status={q.status}
                              label={d.inquiryStatus[q.status]}
                            />
                          </TableCell>
                          <TableCell className="pe-6 text-end text-xs text-muted-foreground whitespace-nowrap">
                            <time
                              dateTime={q.createdAt.toISOString()}
                              title={dateTime(q.createdAt, lang)}
                            >
                              {shortTime(q.createdAt, lang)}
                            </time>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </PageBody>
  )
}

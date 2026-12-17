import { NextResponse } from "next/server"

import type { OrderParams } from "@/lib/order-filters"
import type { LocaleType } from "@/types"

import { can, isAgency } from "@/lib/access"
import { audit } from "@/lib/auth"
import { PERSON, who } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { orderFilters } from "@/lib/order-filters"
import { db } from "@/lib/prisma"

export const dynamic = "force-dynamic"

/** More than this and the export asks for a narrower filter */
const MAX_ROWS = 20_000

/**
 * The order list as CSV, with the same filters as the page. Super admins get
 * every order; agency admins only their company's (orderScope). ID and card
 * numbers are never included.
 */
export async function GET(
  request: Request,
  props: { params: Promise<{ lang: string }> }
) {
  const lang = ((await props.params).lang === "en" ? "en" : "zh") as LocaleType
  const me = await guard()
  if (!me || !can(me.role, "exportOrders"))
    return NextResponse.json({ error: "forbidden" }, { status: 403 })

  const sp = Object.fromEntries(
    new URL(request.url).searchParams
  ) as OrderParams
  const f = orderFilters(me, sp)
  const d = await getDictionary(lang)
  const t = d.inquiries.csv

  const total = await db.inquiry.count({ where: f.where })
  if (total > MAX_ROWS)
    return new NextResponse(t.tooMany.replace("{max}", String(MAX_ROWS)), {
      status: 413,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })

  const rows = await db.inquiry.findMany({
    where: f.where,
    orderBy: { createdAt: "desc" },
    select: {
      reference: true,
      status: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      type: true,
      carrierName: true,
      planTitle: true,
      planPrice: true,
      simFee: true,
      assignedToId: true,
      resultPhone: true,
      resultAccount: true,
      createdAt: true,
      agency: { select: { name: true, canSeeResultNumbers: true } },
      placedBy: { select: PERSON },
    },
  })
  // 负责人 isn't a relation: look the names up once
  const assigneeIds = [
    ...new Set(rows.map((r) => r.assignedToId).filter(Boolean)),
  ] as string[]
  const assignees = new Map(
    (
      await db.user.findMany({
        where: { id: { in: assigneeIds } },
        select: { id: true, ...PERSON },
      })
    ).map((u) => [u.id, who(u, d.users.deletedSuffix)])
  )

  const time = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Toronto",
    dateStyle: "short",
    timeStyle: "short",
  })
  const money = (v: unknown) => (v == null ? "" : Number(v).toFixed(2))
  // Agencies see result numbers only when we allow it (same as the order page)
  const numbersOk = (r: (typeof rows)[number]) =>
    !isAgency(me.role) || Boolean(r.agency?.canSeeResultNumbers)

  const header = [
    t.reference,
    t.status,
    t.lastName,
    t.firstName,
    t.phone,
    t.email,
    t.type,
    t.carrier,
    t.plan,
    t.monthly,
    t.simFee,
    t.agency,
    t.placedBy,
    t.assignee,
    t.resultPhone,
    t.resultAccount,
    t.submitted,
  ]
  const lines = rows.map((r) => [
    r.reference,
    d.inquiryStatus[r.status],
    r.lastName,
    r.firstName,
    r.phone,
    r.email ?? "",
    d.inquiryType[r.type],
    r.carrierName ?? "",
    r.planTitle ?? "",
    money(r.planPrice),
    money(r.simFee),
    r.agency?.name ?? t.direct,
    r.placedBy ? who(r.placedBy, d.users.deletedSuffix) : "",
    r.assignedToId ? (assignees.get(r.assignedToId) ?? "") : "",
    numbersOk(r) ? (r.resultPhone ?? "") : "",
    numbersOk(r) ? (r.resultAccount ?? "") : "",
    time.format(r.createdAt),
  ])

  await audit(me.id, "export", "Inquiry", undefined, {
    rows: rows.length,
    filters: f.params,
  })

  // BOM so Excel opens Chinese text correctly; CRLF line ends
  const body =
    "\uFEFF" + [header, ...lines].map((l) => l.map(cell).join(",")).join("\r\n")
  const stamp = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Toronto",
  }).format(new Date())
  const fileName = await exportName(f, t, d, stamp)
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="orders-${stamp}.csv"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "cache-control": "no-store",
    },
  })
}

/**
 * One CSV cell: quoted when needed. A value starting with = + - @ (or a tab /
 * carriage return) gets a leading ' so a spreadsheet shows it as text instead
 * of running it as a formula.
 */
function cell(v: string | null) {
  let s = String(v ?? "")
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * A file name that says what's inside: 订单-枫叶代理-代理小李-2026-12-01至2026-12-17.csv
 * (status, agency, placed by, assigned to, dates — whichever were used;
 * today's date when no dates were picked).
 */
async function exportName(
  f: ReturnType<typeof orderFilters>,
  t: Awaited<ReturnType<typeof getDictionary>>["inquiries"]["csv"],
  d: Awaited<ReturnType<typeof getDictionary>>,
  stamp: string
) {
  const userName = async (id?: string) =>
    id
      ? (await db.user.findUnique({ where: { id }, select: { name: true } }))
          ?.name
      : undefined
  const parts = [
    t.fileName,
    f.status ? d.inquiryStatus[f.status] : undefined,
    f.agency === "direct"
      ? t.direct
      : f.agency
        ? (
            await db.agency.findUnique({
              where: { id: f.agency },
              select: { name: true },
            })
          )?.name
        : undefined,
    await userName(f.placedBy),
    f.assignee === "none" ? t.unassigned : await userName(f.assignee),
    f.from && f.to
      ? f.from === f.to
        ? f.from
        : `${f.from}${t.rangeSep}${f.to}`
      : f.from
        ? t.since.replace("{d}", f.from)
        : f.to
          ? t.until.replace("{d}", f.to)
          : stamp,
  ]
  return (
    parts
      .filter(Boolean)
      // Characters a file name can't hold on Windows / macOS
      .map((p) =>
        String(p)
          .replace(/[\\/:*?"<>|\s]+/g, "_")
          .slice(0, 40)
      )
      .join("-") + ".csv"
  )
}

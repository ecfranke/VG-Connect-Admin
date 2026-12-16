import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, CircleCheck, Mail, Phone } from "lucide-react"

import type { OrderInfo } from "@/lib/links"
import type { IdMasked } from "@/lib/sensitive"
import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { dateOnly, dateTime, phone } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { db } from "@/lib/prisma"
import { purgeDate, purgeExpiredIdData } from "@/lib/sensitive"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DeleteInquiryButton } from "../_components/delete-inquiries"
import { AccountNumber } from "./_components/account-number"
import { IdPanel } from "./_components/id-panel"
import { InquiryControls, NoteForm } from "./_components/inquiry-controls"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Inquiry" }
export const dynamic = "force-dynamic"

export default async function InquiryPage(props: {
  params: Promise<{ lang: string; id: string }>
}) {
  const { id } = await props.params
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard()
  if (!me) return <Forbidden locale={lang} />
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  await purgeExpiredIdData()

  const [q, staff] = await Promise.all([
    db.inquiry.findUnique({
      where: { id },
      include: {
        notes: {
          orderBy: { createdAt: "desc" },
          include: { author: { select: { name: true } } },
        },
        link: {
          select: { id: true, createdBy: { select: { name: true } } },
        },
      },
    }),
    db.user.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ])
  if (!q) notFound()

  const order = q.orderInfo as OrderInfo | null
  const stamp = new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-CA", {
    timeZone: "America/Toronto",
    dateStyle: "medium",
    timeStyle: "short",
  })
  const cad = (n: number) =>
    new Intl.NumberFormat(lang === "zh" ? "zh-CN" : "en-CA", {
      style: "currency",
      currency: "CAD",
      currencyDisplay: "narrowSymbol",
    }).format(n)

  const rows: [string, React.ReactNode][] = [
    [d.inquiries.type, d.inquiryType[q.type]],
    [
      d.inquiries.source,
      q.source === "LINK" ? (
        <span>
          {d.inquiries.sourceLink.replace(
            "{name}",
            q.link?.createdBy?.name ?? "—"
          )}
          {q.link && (
            <Link
              href={`/${lang}/links/${q.link.id}`}
              className="ms-2 text-primary underline-offset-4 hover:underline"
            >
              {d.inquiries.viewLink}
            </Link>
          )}
        </span>
      ) : (
        d.inquiries.sourceWeb
      ),
    ],
    [
      d.inquiries.customerType,
      q.customerType === "BUSINESS"
        ? d.inquiries.business
        : d.inquiries.personal,
    ],
    ...(q.companyName
      ? ([[d.inquiries.companyName, q.companyName]] as [
          string,
          React.ReactNode,
        ][])
      : []),
    [d.inquiries.plan, q.planTitle ?? "—"],
    [d.inquiries.carrier, q.carrierName ?? "—"],
    ...(q.planBilling
      ? ([[d.inquiries.billing, d.billing[q.planBilling]]] as [
          string,
          string,
        ][])
      : []),
    ...(q.addressLine
      ? ([
          [
            d.inquiries.address,
            <span key="a" className="whitespace-pre-line">
              {[
                [q.addressUnit, q.addressLine].filter(Boolean).join(" - "),
                [q.city, q.province, q.postalCode].filter(Boolean).join(" "),
              ].join("\n")}
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : ([[d.inquiries.postalCode, q.postalCode ?? "—"]] as [
          string,
          string,
        ][])),
    ...(q.birthDate
      ? ([[d.inquiries.birthDate, q.birthDate.toISOString().slice(0, 10)]] as [
          string,
          string,
        ][])
      : []),
    [
      d.inquiries.preferredContact,
      (d.inquiries.contactMethods as Record<string, string>)[
        q.preferredContact
      ] ?? q.preferredContact,
    ],
    [
      d.inquiries.preferredLanguage,
      q.preferredLanguage === "zh" ? "中文" : "English",
    ],
    [
      d.inquiries.bestTime,
      q.bestTime
        ? ((d.inquiries.bestTimes as Record<string, string>)[q.bestTime] ??
          q.bestTime)
        : "—",
    ],
    [d.inquiries.consent, q.consent ? d.common.yes : d.common.no],
    [d.inquiries.received, dateTime(q.createdAt, lang)],
  ]

  return (
    <PageBody>
      <PageHeader
        back={
          <Button
            variant="link"
            className="h-auto p-0 text-muted-foreground"
            asChild
          >
            <Link href={`/${lang}/inquiries`}>
              <ChevronLeft className="me-1 size-4 rtl:rotate-180" aria-hidden />
              {d.inquiries.title}
            </Link>
          </Button>
        }
        title={q.companyName ? `${q.name} · ${q.companyName}` : q.name}
        subtitle={`${d.inquiries.reference} ${q.reference}`}
        actions={
          <StatusBadge status={q.status} label={d.inquiryStatus[q.status]} />
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid gap-4 lg:col-span-2 content-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{d.inquiries.contact}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={`tel:${q.phone}`}>
                  <Phone className="me-2 size-4" aria-hidden />
                  {d.inquiries.call} {phone(q.phone)}
                </a>
              </Button>
              {q.email && (
                <Button variant="outline" asChild>
                  <a
                    href={`mailto:${q.email}?subject=${encodeURIComponent(q.reference)}`}
                  >
                    <Mail className="me-2 size-4" aria-hidden />
                    {q.email}
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{d.inquiries.details}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {rows.map(([k, v]) => (
                  <div key={k} className="grid gap-0.5">
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="text-sm">{v}</dd>
                  </div>
                ))}
              </dl>
              {q.message && (
                <div className="mt-5 grid gap-1">
                  <p className="text-xs text-muted-foreground">
                    {d.inquiries.message}
                  </p>
                  {/* Rendered as plain text — React escapes it, never HTML */}
                  <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">
                    {q.message}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {q.source === "LINK" && (order || q.termsText) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {d.inquiries.confirmTitle}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 text-sm">
                {order && (
                  <div className="rounded-lg border p-4">
                    <p className="font-medium">
                      {order.carrier} · {order.plan}
                    </p>
                    <p className="text-muted-foreground">
                      {order.detail} · {d.billing[order.billing]}
                    </p>
                    <p className="mt-1 tabular-nums">
                      {cad(order.promoPrice ?? order.price)}
                      {d.links.perMonth}
                      {order.promoPrice != null && (
                        <span className="ms-2 text-muted-foreground">
                          {order.promoMonths ? (
                            d.links.forMonths
                              .replace("{n}", String(order.promoMonths))
                              .replace("{price}", cad(order.price))
                          ) : (
                            <s>{cad(order.price)}</s>
                          )}
                        </span>
                      )}
                    </p>
                    {order.note && (
                      <p className="mt-2 whitespace-pre-line border-t pt-2">
                        {order.note}
                      </p>
                    )}
                  </div>
                )}
                {q.termsAcceptedAt && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <CircleCheck
                      className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden
                    />
                    {d.inquiries.confirmedAt.replace(
                      "{time}",
                      stamp.format(q.termsAcceptedAt)
                    )}
                  </p>
                )}
                {q.termsText && (
                  <details className="rounded-lg border">
                    <summary className="cursor-pointer px-4 py-2.5 font-medium">
                      {d.inquiries.termsAgreed}
                    </summary>
                    <p className="whitespace-pre-line border-t px-4 py-3 text-muted-foreground">
                      {q.termsText}
                    </p>
                  </details>
                )}
              </CardContent>
            </Card>
          )}

          {q.lineOption && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{d.line.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {(
                    [
                      [
                        d.line.option,
                        q.lineOption === "PORT" ? d.line.port : d.line.new,
                      ],
                      ...(q.lineOption === "PORT"
                        ? ([
                            [
                              d.line.portNumber,
                              q.portNumber ? phone(q.portNumber) : "—",
                            ],
                            [d.line.currentCarrier, q.currentCarrier],
                            [
                              d.line.account,
                              q.portAccountLast4 ? (
                                <AccountNumber
                                  key="acct"
                                  inquiryId={q.id}
                                  last4={q.portAccountLast4}
                                  hasData={Boolean(q.portAccountEnc)}
                                  t={{
                                    show: d.idData.show,
                                    hide: d.idData.hide,
                                    deleted: d.line.accountDeleted,
                                    keyError: d.idData.keyError,
                                    error: d.common.error,
                                  }}
                                />
                              ) : (
                                "—"
                              ),
                            ],
                          ] as [string, React.ReactNode][])
                        : []),
                      // Port-ins saved before SIM type was asked have none
                      ...(q.simType
                        ? ([
                            [
                              d.line.simType,
                              q.simType === "ESIM"
                                ? d.line.esim
                                : d.line.physical,
                            ],
                            ...(q.simType === "ESIM"
                              ? [
                                  [d.line.eid, q.eid],
                                  [d.line.imei, q.imei],
                                ]
                              : [[d.line.iccid, q.iccid ?? d.line.notYet]]),
                          ] as [string, React.ReactNode][])
                        : []),
                    ] as [string, React.ReactNode][]
                  ).map(([k, v]) => (
                    <div key={k} className="grid gap-0.5">
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd
                        className={
                          k === d.line.option ||
                          k === d.line.simType ||
                          k === d.line.currentCarrier
                            ? "text-sm"
                            : "font-mono text-sm tabular-nums break-all"
                        }
                      >
                        {v ?? "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
                {q.portAccountEnc && !q.idOption && (
                  <p className="mt-4 text-xs text-muted-foreground">
                    {d.idData.viewLogged}{" "}
                    {q.closedAt &&
                      d.idData.autoDelete.replace(
                        "{date}",
                        dateOnly(purgeDate(q.closedAt)!, lang)
                      )}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {(q.idOption || q.idPurgedAt) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{d.idData.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <IdPanel
                  inquiryId={q.id}
                  masked={(q.idMasked as IdMasked | null) ?? null}
                  hasData={Boolean(q.idDataEnc)}
                  purgedAt={q.idPurgedAt ? dateOnly(q.idPurgedAt, lang) : null}
                  deleteOn={
                    q.closedAt ? dateOnly(purgeDate(q.closedAt)!, lang) : null
                  }
                  t={{
                    ...d.idData,
                    cancel: d.common.cancel,
                    error: d.common.error,
                  }}
                />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{d.inquiries.notes}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <NoteForm
                inquiryId={q.id}
                t={{
                  addNote: d.inquiries.addNote,
                  placeholder: d.inquiries.notePlaceholder,
                  saved: d.common.saved,
                  error: d.common.error,
                }}
              />
              {q.notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {d.inquiries.noNotes}
                </p>
              ) : (
                <ol className="grid gap-3">
                  {q.notes.map((n) => (
                    <li key={n.id} className="rounded-lg border p-3">
                      <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {n.author?.name ?? "—"} · {dateTime(n.createdAt, lang)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="content-start h-fit">
          <CardHeader>
            <CardTitle className="text-base">
              {d.inquiries.updateStatus}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <InquiryControls
              id={q.id}
              status={q.status}
              assignedToId={q.assignedToId}
              staff={staff}
              t={{
                status: d.common.status,
                assignedTo: d.inquiries.assignedTo,
                unassigned: d.inquiries.unassigned,
                statuses: d.inquiryStatus,
                saved: d.common.saved,
                error: d.common.error,
              }}
            />
            {me.role === "OWNER" && (
              <div className="mt-6 border-t pt-4">
                <DeleteInquiryButton
                  id={q.id}
                  reference={q.reference}
                  listHref={`/${lang}/inquiries`}
                  t={{
                    ...d.inquiries.remove,
                    error: d.common.error,
                  }}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageBody>
  )
}

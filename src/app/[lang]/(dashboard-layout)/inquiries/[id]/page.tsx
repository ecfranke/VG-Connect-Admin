import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, CircleCheck, Mail, Phone } from "lucide-react"

import type { OrderInfo } from "@/lib/links"
import type { IdMasked } from "@/lib/sensitive"
import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { INTERNAL, can, isAgency, orderScope } from "@/lib/access"
import { PERSON, dateOnly, dateTime, phone, who } from "@/lib/format"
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
import { OrderFlow } from "./_components/order-flow"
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

  const internal = can(me.role, "seeAllOrders")
  const manage = can(me.role, "manageOrders")
  const [q, staff, carriers] = await Promise.all([
    // Only orders this person may see; anything else is "not found"
    db.inquiry.findFirst({
      where: { AND: [{ id }, orderScope(me)] },
      include: {
        // Internal notes: only our own people
        notes: {
          where: manage ? {} : { id: "__none__" },
          orderBy: { createdAt: "desc" },
          include: { author: { select: PERSON } },
        },
        links: {
          orderBy: { createdAt: "asc" },
          select: { id: true, createdBy: { select: PERSON } },
        },
        events: {
          orderBy: { createdAt: "asc" },
          include: { actor: { select: PERSON } },
        },
        agency: { select: { name: true, canSeeResultNumbers: true } },
        dispatchCarrier: { select: { name: true } },
        processor: { select: PERSON },
        placedBy: { select: PERSON },
      },
    }),
    manage
      ? db.user.findMany({
          where: { active: true, role: { in: INTERNAL } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : [],
    can(me.role, "dispatch")
      ? db.carrier.findMany({
          where: { active: true },
          select: { id: true, name: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        })
      : [],
  ])
  if (!q) notFound()

  // Dispatch suggests the plan's own carrier
  const planCarrierId = q.planId
    ? ((q.type === "MOBILE"
        ? await db.mobilePlan.findUnique({
            where: { id: q.planId },
            select: { carrierId: true },
          })
        : q.type === "INTERNET"
          ? await db.internetPlan.findUnique({
              where: { id: q.planId },
              select: { carrierId: true },
            })
          : null
      )?.carrierId ?? null)
    : null
  // Whoever placed it fills in the replacement: the agency for its orders,
  // our staff for direct ones
  const isPlacer = q.agencyId
    ? isAgency(me.role) && me.agencyId === q.agencyId
    : me.role === "OWNER" || me.role === "STAFF"
  const reveal = can(me.role, "revealSensitive")
  const link = q.links[0]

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

  // As on the customer's ID: 姓 then 名 in Chinese, First then Last in English
  const nameRows: [string, React.ReactNode][] =
    q.firstName || q.lastName
      ? lang === "zh"
        ? [
            [d.inquiries.lastName, q.lastName || "—"],
            [d.inquiries.firstName, q.firstName || "—"],
          ]
        : [
            [d.inquiries.firstName, q.firstName || "—"],
            [d.inquiries.lastName, q.lastName || "—"],
          ]
      : []
  type Row = [string, React.ReactNode]
  // Customer: who they are and where
  const customerRows: Row[] = [
    ...nameRows,
    [
      d.inquiries.customerType,
      q.customerType === "BUSINESS"
        ? d.inquiries.business
        : d.inquiries.personal,
    ],
    ...(q.companyName
      ? ([[d.inquiries.companyName, q.companyName]] as Row[])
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
        ] as Row[])
      : ([[d.inquiries.postalCode, q.postalCode ?? "—"]] as Row[])),
    ...(q.birthDate
      ? ([
          [d.inquiries.birthDate, q.birthDate.toISOString().slice(0, 10)],
        ] as Row[])
      : []),
  ]
  // Contact preferences
  const contactRows: Row[] = [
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
  ]
  // The order: what, from where, when
  const rows: Row[] = [
    [d.inquiries.type, d.inquiryType[q.type]],
    ...(internal
      ? ([[d.inquiries.agency, q.agency?.name ?? d.inquiries.direct]] as [
          string,
          React.ReactNode,
        ][])
      : []),
    [
      d.inquiries.source,
      q.source === "LINK" || q.source === "ENTRY" ? (
        <span>
          {(q.source === "ENTRY"
            ? d.inquiries.sourceEntry
            : d.inquiries.sourceLink
          ).replace(
            "{name}",
            who(q.placedBy, d.users.deletedSuffix) ??
              who(link?.createdBy, d.users.deletedSuffix) ??
              "—"
          )}
          {link && can(me.role, "placeOrders") && (
            <Link
              href={`/${lang}/links/${link.id}`}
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
    [d.inquiries.plan, q.planTitle ?? "—"],
    [d.inquiries.carrier, q.carrierName ?? "—"],
    ...(q.planBilling
      ? ([[d.inquiries.billing, d.billing[q.planBilling]]] as [
          string,
          string,
        ][])
      : []),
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

      {/* Below lg both columns dissolve into one list, so 「办理进度」 can
          come first instead of after every detail card */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="contents content-start gap-4 lg:col-span-2 lg:grid">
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
              {/* Three groups instead of one long list */}
              <div className="grid gap-6">
                {(
                  [
                    [d.inquiries.groupCustomer, customerRows],
                    [d.inquiries.groupOrder, rows],
                    [d.inquiries.groupContact, contactRows],
                  ] as [string, Row[]][]
                ).map(([title, list], gi) => (
                  <section
                    key={title}
                    aria-label={title}
                    className={gi ? "border-t pt-5" : undefined}
                  >
                    <h3 className="mb-3 text-sm font-semibold">{title}</h3>
                    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                      {list.map(([k, v]) => (
                        <div key={k} className="grid gap-0.5">
                          <dt className="text-xs text-muted-foreground">{k}</dt>
                          <dd className="text-sm">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
              </div>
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

          {(q.source === "LINK" || q.source === "ENTRY") &&
            (order || q.termsText) && (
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
                      {(order.simFee || order.esimFee) && (
                        <p className="text-muted-foreground tabular-nums">
                          {d.line.simFee}
                          {lang === "zh" ? "：" : ": "}
                          {[
                            order.simFee
                              ? `${d.line.physical} ${cad(order.simFee)}`
                              : null,
                            order.esimFee
                              ? `${d.line.esim} ${cad(order.esimFee)}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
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
                                  canReveal={reveal}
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
                            // One-time SIM fee charged (none = no fee)
                            ...(q.simFee != null
                              ? [[d.line.simFee, cad(Number(q.simFee))]]
                              : []),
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
                          k === d.line.simFee ||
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
                  canReveal={reveal}
                  canDelete={manage}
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

          {manage && (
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
                          {who(n.author, d.users.deletedSuffix) ?? "—"} ·{" "}
                          {dateTime(n.createdAt, lang)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="contents h-fit content-start gap-4 lg:grid">
          <Card className="order-first lg:order-none">
            <CardHeader>
              <CardTitle className="text-base">{d.orders.flow}</CardTitle>
            </CardHeader>
            <CardContent>
              <OrderFlow
                id={q.id}
                status={q.status}
                canDispatch={can(me.role, "dispatch")}
                canProcess={can(me.role, "process")}
                canManage={manage}
                canReopenClosed={me.role === "OWNER"}
                replaceHref={
                  q.status === "RETURNED" && isPlacer
                    ? `/${lang}/links/new?replaces=${q.id}`
                    : null
                }
                carriers={carriers}
                defaultCarrierId={q.dispatchCarrierId ?? planCarrierId}
                dispatchedTo={q.dispatchCarrier?.name ?? null}
                returnReason={q.returnReason}
                result={{
                  phone: q.resultPhone,
                  account: q.resultAccount,
                  note: q.resultNote,
                  at: q.resultAt ? dateTime(q.resultAt, lang) : null,
                  processor: who(q.processor, d.users.deletedSuffix),
                }}
                showNumbers={
                  !isAgency(me.role) || Boolean(q.agency?.canSeeResultNumbers)
                }
                t={{
                  ...(d.orders as unknown as Record<string, string>),
                  saved: d.common.saved,
                  error: d.common.error,
                  stale: d.orders.stale,
                }}
              />
            </CardContent>
          </Card>

          {manage && (
            <Card>
              <CardContent className="grid gap-4 pt-6">
                <InquiryControls
                  id={q.id}
                  assignedToId={q.assignedToId}
                  staff={staff}
                  t={{
                    assignedTo: d.inquiries.assignedTo,
                    unassigned: d.inquiries.unassigned,
                    saved: d.common.saved,
                    error: d.common.error,
                  }}
                />
                {can(me.role, "deleteOrders") && (
                  <div className="border-t pt-4">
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
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{d.orders.timeline}</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="grid gap-3 border-s ps-4">
                {q.events.map((ev) => (
                  <li key={ev.id} className="relative text-sm">
                    <span
                      aria-hidden
                      className="absolute -start-[21px] top-1.5 size-2.5 rounded-full border-2 border-background bg-muted-foreground"
                    />
                    <p className="font-medium">
                      {(
                        (d.orders.events as Record<string, string>)[ev.type] ??
                        ev.type
                      ).replace("{detail}", ev.detail ?? "")}
                    </p>
                    {ev.detail && ev.type !== "DISPATCHED" && (
                      // Return reasons and results are for everyone who sees
                      // the order; failure notes too
                      <p className="whitespace-pre-wrap text-muted-foreground">
                        {ev.detail}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {who(ev.actor, d.users.deletedSuffix) ?? d.orders.system}{" "}
                      · {dateTime(ev.createdAt, lang)}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageBody>
  )
}

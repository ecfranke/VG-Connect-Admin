import Link from "next/link"
import { notFound } from "next/navigation"
import { deleteLinks } from "@/actions/links"
import { ChevronLeft } from "lucide-react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN, can, linkScope } from "@/lib/access"
import { PERSON, who } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
import { linkStatus, orderInfo } from "@/lib/links"
import { mailerFor } from "@/lib/mailer"
import { db } from "@/lib/prisma"

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ShareCard } from "../_components/share-card"
import { DeleteOneButton } from "@/components/admin/bulk-delete"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Customer Link" }
export const dynamic = "force-dynamic"

export default async function LinkPage(props: {
  params: Promise<{ lang: string; id: string }>
}) {
  const { lang: l, id } = await props.params
  const lang = l as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(CAN.placeOrders)
  if (!me) return <Forbidden locale={lang} />
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const t = d.links
  const canSend = !me.agency || me.agency.canSendLinks
  const canDelete = can(me.role, "deleteLinks")

  const link = await db.inquiryLink.findFirst({
    where: { AND: [{ id }, linkScope(me)] },
    include: {
      createdBy: { select: PERSON },
      inquiry: { select: { id: true, reference: true } },
    },
  })
  if (!link) notFound()
  const status = linkStatus(link)
  // Shown in the staff member's language; the customer sees theirs
  const order = await orderInfo(link.type, link.planId, lang, link.note)
  const money = (n: number) =>
    new Intl.NumberFormat(lang === "zh" ? "zh-CN" : "en-CA", {
      style: "currency",
      currency: "CAD",
      currencyDisplay: "narrowSymbol",
    }).format(n)
  const when = new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-CA", {
    timeZone: "America/Toronto",
    dateStyle: "medium",
    timeStyle: "short",
  })

  const rows: [string, string][] = [
    [t.statusLabel, t.status[status]],
    [t.sentBy, who(link.createdBy, d.users.deletedSuffix) ?? "—"],
    [t.created, when.format(link.createdAt)],
    [t.expires, when.format(link.expiresAt)],
    [t.locale, link.locale === "zh" ? "中文" : "English"],
    ...(link.name ? ([[t.name, link.name]] as [string, string][]) : []),
    ...(link.phone ? ([[t.phone, link.phone]] as [string, string][]) : []),
    ...(link.email ? ([[t.email, link.email]] as [string, string][]) : []),
    ...(link.emailedTo
      ? ([
          [
            t.emailed,
            `${link.emailedTo} · ${when.format(link.emailedAt ?? link.createdAt)}`,
          ],
        ] as [string, string][])
      : []),
    ...(link.openedAt
      ? ([[t.opened, when.format(link.openedAt)]] as [string, string][])
      : []),
  ]

  return (
    <PageBody>
      <PageHeader
        title={order ? `${order.carrier} · ${order.plan}` : t.title}
        back={
          <Link
            href={`/${lang}/links`}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="me-1 size-4 rtl:rotate-180" aria-hidden />
            {t.title}
          </Link>
        }
        actions={<StatusBadge status={status} label={t.status[status]} />}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ShareCard
          id={link.id}
          lang={lang}
          status={status}
          expiresAt={link.expiresAt.toISOString()}
          defaultEmail={link.email ?? ""}
          emailOn={canSend && Boolean(await mailerFor(me))}
          inquiry={link.inquiry}
          selfEntry={link.selfEntry}
          canSend={canSend}
          t={{ ...t, common: d.common }}
        />
        <Card>
          <CardHeader>
            <CardTitle>{t.orderTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            {order && (
              <div className="mb-6 rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">{order.carrier}</p>
                <p className="text-lg font-semibold">{order.plan}</p>
                <p className="text-sm text-muted-foreground">
                  {order.detail} · {d.billing[order.billing]}
                </p>
                <p className="mt-2 text-lg font-semibold tabular-nums">
                  {money(order.promoPrice ?? order.price)}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t.perMonth}
                  </span>
                  {order.promoPrice != null && (
                    <span className="ms-2 text-sm font-normal text-muted-foreground">
                      {order.promoMonths ? (
                        t.forMonths
                          .replace("{n}", String(order.promoMonths))
                          .replace("{price}", money(order.price))
                      ) : (
                        <s>{money(order.price)}</s>
                      )}
                    </span>
                  )}
                </p>
                {order.note && (
                  <p className="mt-3 whitespace-pre-line border-t pt-3 text-sm">
                    {order.note}
                  </p>
                )}
              </div>
            )}
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k} className="grid gap-0.5">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="text-sm break-all">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
          {canDelete && (
            <CardFooter className="border-t pt-4">
              <DeleteOneButton
                id={link.id}
                title={t.remove.confirmOne.replace(
                  "{name}",
                  [link.name || link.email || link.phone, order?.plan]
                    .filter(Boolean)
                    .join(" · ") || t.title
                )}
                t={{ ...t.remove, error: d.common.error }}
                action={deleteLinks}
                after={`/${lang}/links`}
              />
            </CardFooter>
          )}
        </Card>
      </div>
    </PageBody>
  )
}

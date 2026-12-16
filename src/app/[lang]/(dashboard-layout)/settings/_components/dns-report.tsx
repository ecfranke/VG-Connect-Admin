"use client"

import { CircleCheck, CircleHelp, TriangleAlert } from "lucide-react"

import type { DnsItem, DnsReport } from "@/lib/email-dns"
import type { DictionaryType } from "@/lib/get-dictionary"

type T = DictionaryType["linkSettings"]

function Row({
  name,
  item,
  t,
}: {
  name: "spf" | "dkim" | "dmarc"
  item: DnsItem
  t: T
}) {
  const Icon =
    item.status === "ok"
      ? CircleCheck
      : item.status === "unknown"
        ? CircleHelp
        : TriangleAlert
  return (
    <li className="grid gap-1.5 border-t py-3 first:border-t-0">
      <p className="flex items-center gap-2 font-medium">
        <Icon
          aria-hidden
          className={
            item.status === "ok"
              ? "size-4 text-emerald-600 dark:text-emerald-400"
              : item.status === "unknown"
                ? "size-4 text-muted-foreground"
                : "size-4 text-amber-600 dark:text-amber-400"
          }
        />
        {t.dns[name]}
        <span className="font-normal text-muted-foreground">
          · {t.dnsStatus[item.status]}
        </span>
      </p>
      <p className="text-muted-foreground">{t.dnsWhy[name]}</p>
      {item.found && (
        <p className="break-all font-mono text-xs">{item.found}</p>
      )}
      {item.status !== "ok" && name === "dkim" && <p>{t.dnsDkimHow}</p>}
      {item.suggest && (
        <div className="grid gap-1 rounded-md bg-muted p-3 text-xs">
          <p className="font-medium">{t.dnsAdd}</p>
          <p>
            <span className="text-muted-foreground">{t.dnsHost}</span>{" "}
            <span className="font-mono">{item.suggest.host}</span>
            <span className="text-muted-foreground">
              {" "}
              · {item.suggest.type}
            </span>
          </p>
          <p className="break-all font-mono select-all">{item.suggest.value}</p>
        </div>
      )}
    </li>
  )
}

function LinkNote({ report, t }: { report: DnsReport; t: T }) {
  if (!report.link?.risky) return null
  return (
    <p className="flex gap-2 border-t py-3">
      <TriangleAlert
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
      />
      <span>{t.dnsLinkRisky.replace("{host}", report.link.host)}</span>
    </p>
  )
}

/** Result of "Check sender setup" */
export function DnsReportView({ report, t }: { report: DnsReport; t: T }) {
  if (report.kind === "free")
    return (
      <div role="status" className="rounded-lg border px-4 pt-4 text-sm">
        <p className="font-medium">
          {t.dnsFreeTitle.replace("{domain}", report.domain)}
        </p>
        <p className="mt-1 pb-3 text-muted-foreground">{t.dnsFreeBody}</p>
        <LinkNote report={report} t={t} />
      </div>
    )
  return (
    <div role="status" className="rounded-lg border px-4 py-1 text-sm">
      <p className="pt-3 font-medium">
        {t.dnsTitle.replace("{domain}", report.domain)}
      </p>
      <ul>
        <Row name="spf" item={report.spf} t={t} />
        <Row name="dkim" item={report.dkim} t={t} />
        <Row name="dmarc" item={report.dmarc} t={t} />
      </ul>
      <LinkNote report={report} t={t} />
    </div>
  )
}

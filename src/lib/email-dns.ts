import "server-only"

import { promises as dns } from "node:dns"

/**
 * Why mail lands in spam, as far as DNS can tell: is the sending domain
 * allowed to use this provider (SPF), does the provider sign for it (DKIM),
 * and is there a DMARC policy. Free mailboxes (gmail.com…) are signed by the
 * provider itself, so there's nothing to set up there.
 */
export type DnsItem = {
  status: "ok" | "missing" | "wrong" | "unknown"
  found?: string
  /** A record to add, when we can say exactly what it is */
  suggest?: { host: string; type: "TXT" | "CNAME"; value: string }
}
/** The site the customer links point at; some TLDs are mostly spam */
export type LinkDomain = { host: string; risky: boolean } | null

export type DnsReport = { link: LinkDomain } & (
  | { kind: "free"; domain: string }
  | {
      kind: "domain"
      domain: string
      provider: "GMAIL" | "M365" | "CUSTOM"
      spf: DnsItem
      dkim: DnsItem
      dmarc: DnsItem
    }
)

const RISKY_TLDS = new Set([
  "xyz",
  "top",
  "click",
  "link",
  "icu",
  "buzz",
  "cyou",
  "rest",
  "monster",
  "cfd",
  "sbs",
  "quest",
  "bond",
  "cam",
  "gq",
  "tk",
  "ml",
  "cf",
  "ga",
])

export function linkDomain(siteUrl: string | undefined): LinkDomain {
  try {
    const host = new URL(siteUrl ?? "").hostname
    if (!host || host === "localhost" || /^[\d.]+$/.test(host)) return null
    return { host, risky: RISKY_TLDS.has(host.split(".").pop() ?? "") }
  } catch {
    return null
  }
}

export const FREE_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "live.ca",
  "msn.com",
  "yahoo.com",
  "yahoo.ca",
  "icloud.com",
  "me.com",
  "qq.com",
  "163.com",
  "126.com",
])

const SPF_INCLUDE = {
  GMAIL: "include:_spf.google.com",
  M365: "include:spf.protection.outlook.com",
} as const

type Lookup = {
  txt: (name: string) => Promise<string[]>
  cname: (name: string) => Promise<string[]>
}

const withTimeout = <T>(p: Promise<T>) =>
  Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), 5000)
    ),
  ])

const realLookup: Lookup = {
  txt: async (name) =>
    (await withTimeout(dns.resolveTxt(name))).map((r) => r.join("")),
  cname: (name) => withTimeout(dns.resolveCname(name)),
}

/** [] when the name doesn't exist; null when DNS itself failed */
async function safe(fn: () => Promise<string[]>) {
  try {
    return await fn()
  } catch (e) {
    const code = (e as { code?: string })?.code
    return code === "ENOTFOUND" || code === "ENODATA" ? [] : null
  }
}

export async function checkEmailDns(
  domain: string,
  provider: "GMAIL" | "M365" | "CUSTOM",
  ownerEmail: string,
  lookup: Lookup = realLookup,
  link: LinkDomain = null
): Promise<DnsReport> {
  domain = domain.toLowerCase()
  if (FREE_DOMAINS.has(domain)) return { kind: "free", domain, link }

  // SPF
  const txt = await safe(() => lookup.txt(domain))
  const spfRecords = (txt ?? []).filter((r) => /^v=spf1\b/i.test(r))
  const include = provider === "CUSTOM" ? null : SPF_INCLUDE[provider]
  let spf: DnsItem
  if (txt === null) spf = { status: "unknown" }
  else if (spfRecords.length === 0)
    spf = {
      status: "missing",
      suggest: include
        ? { host: domain, type: "TXT", value: `v=spf1 ${include} ~all` }
        : undefined,
    }
  else if (spfRecords.length > 1)
    // Two SPF records = both ignored
    spf = { status: "wrong", found: spfRecords.join(" | ") }
  else if (include && !spfRecords[0].toLowerCase().includes(include))
    spf = {
      status: "wrong",
      found: spfRecords[0],
      suggest: {
        host: domain,
        type: "TXT",
        value: spfRecords[0].replace(/^v=spf1\s*/i, `v=spf1 ${include} `),
      },
    }
  else spf = { status: "ok", found: spfRecords[0] }

  // DKIM: only checkable where we know the provider's selector
  let dkim: DnsItem
  if (provider === "GMAIL") {
    const r = await safe(() => lookup.txt(`google._domainkey.${domain}`))
    dkim =
      r === null
        ? { status: "unknown" }
        : r.some((v) => /p=/.test(v))
          ? { status: "ok", found: `google._domainkey.${domain}` }
          : { status: "missing" }
  } else if (provider === "M365") {
    const [c, t] = await Promise.all([
      safe(() => lookup.cname(`selector1._domainkey.${domain}`)),
      safe(() => lookup.txt(`selector1._domainkey.${domain}`)),
    ])
    dkim =
      c === null && t === null
        ? { status: "unknown" }
        : (c?.length ?? 0) > 0 || (t ?? []).some((v) => /p=/.test(v))
          ? { status: "ok", found: `selector1._domainkey.${domain}` }
          : { status: "missing" }
  } else dkim = { status: "unknown" }

  // DMARC
  const d = await safe(() => lookup.txt(`_dmarc.${domain}`))
  const dmarcRec = (d ?? []).find((r) => /^v=DMARC1\b/i.test(r))
  const dmarc: DnsItem =
    d === null
      ? { status: "unknown" }
      : dmarcRec
        ? { status: "ok", found: dmarcRec }
        : {
            status: "missing",
            suggest: {
              host: `_dmarc.${domain}`,
              type: "TXT",
              value: `v=DMARC1; p=none; rua=mailto:${ownerEmail}`,
            },
          }

  return { kind: "domain", domain, provider, spf, dkim, dmarc, link }
}

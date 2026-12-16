import type { LocaleType } from "@/types"

export function money(
  value: number | string | null | undefined,
  locale: LocaleType
) {
  if (value == null || value === "") return "—"
  return new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-CA", {
    style: "currency",
    currency: "CAD",
    currencyDisplay: "narrowSymbol",
  }).format(Number(value))
}

export function dateTime(
  value: Date | string | null | undefined,
  locale: LocaleType
) {
  if (!value) return "—"
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Toronto",
  }).format(new Date(value))
}

export function dateOnly(
  value: Date | string | null | undefined,
  locale: LocaleType
) {
  if (!value) return "—"
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-CA", {
    dateStyle: "medium",
    timeZone: "America/Toronto",
  }).format(new Date(value))
}

/** Pick the Chinese field when viewing in Chinese and it's filled in */
export function pick(
  en: string,
  zh: string | null | undefined,
  locale: LocaleType
) {
  return locale === "zh" && zh ? zh : en
}

export function phone(value: string) {
  const d = value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")
  return d.length === 10
    ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
    : value
}

/** yyyy-MM-ddTHH:mm for <input type="datetime-local"> in Toronto time */
export function toLocalInput(value: Date | null | undefined) {
  if (!value) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(value)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00"
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`
}

/** What to select for a person shown in history (name + deleted mark) */
export const PERSON = { name: true, deletedAt: true } as const

/** A person's name; deleted accounts keep theirs, marked as deleted */
export function who(
  u: { name: string; deletedAt: Date | null } | null | undefined,
  deletedSuffix: string
) {
  if (!u) return null
  return u.deletedAt ? `${u.name}${deletedSuffix}` : u.name
}

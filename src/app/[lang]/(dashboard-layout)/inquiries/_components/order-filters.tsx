"use client"

import { useState, useTransition } from "react"
import { usePathname, useRouter } from "next/navigation"
import { CalendarDays, ChevronDown, ListFilter, Search, X } from "lucide-react"

import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type Person = { id: string; name: string }
export type PeopleGroup = {
  /** null = our own company */
  agencyId: string | null
  label: string
  people: Person[]
}

export type OrderFilterText = {
  agency: string
  placedBy: string
  assignee: string
  dates: string
  from: string
  to: string
  any: string
  direct: string
  unassigned: string
  clear: string
  show: string
  today: string
  thisWeek: string
  thisMonth: string
  lastMonth: string
  allTime: string
  since: string
  until: string
}

const ANY = "__any"
const EXTRA = ["agency", "placedBy", "assignee", "from", "to"] as const

// ---- dates (Toronto calendar days, YYYY-MM-DD) ----
const torontoToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(
    new Date()
  )
const shift = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
function presets(today: string) {
  const d = new Date(`${today}T12:00:00Z`)
  const monday = shift(today, -((d.getUTCDay() + 6) % 7))
  const monthStart = today.slice(0, 8) + "01"
  const lastMonthEnd = shift(monthStart, -1)
  return {
    today: [today, today],
    thisWeek: [monday, today],
    thisMonth: [monthStart, today],
    lastMonth: [lastMonthEnd.slice(0, 8) + "01", lastMonthEnd],
  } as const
}
type PresetKey = keyof ReturnType<typeof presets>

/**
 * One bar for finding orders: search, then 代理公司 / 下单人 / 负责人 /
 * 提交日期 as pills that show their value when set (so what's active is
 * visible at a glance), then 清除筛选. Phones fold the pills behind 「筛选」
 * with the export button beside it. Every change updates the URL (back to
 * page 1); the status chips keep their value.
 */
export function OrderToolbar({
  t,
  searchText,
  lang,
  access,
  values,
  agencies,
  people,
  assignees,
  exportButton,
}: {
  t: OrderFilterText
  searchText: { placeholder: string; label: string; button: string }
  lang: string
  access: {
    agency: boolean
    placedBy: boolean
    assignee: boolean
    dates: boolean
  }
  /** Current filters as URL params (status, q, agency, …) */
  values: Record<string, string>
  agencies: Person[]
  people: PeopleGroup[]
  assignees: Person[]
  /** Phones: shown next to 「筛选」 */
  exportButton?: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)

  const go = (next: URLSearchParams) => {
    next.delete("page")
    const s = next.toString()
    start(() => router.push(`${pathname}${s ? `?${s}` : ""}`))
  }
  const set = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(values)
    for (const [k, v] of Object.entries(changes))
      if (v && v !== ANY) next.set(k, v)
      else next.delete(k)
    // Picking an agency drops a 下单人 from another company
    if ("agency" in changes && values.placedBy) {
      const group = people.find((g) =>
        g.people.some((p) => p.id === values.placedBy)
      )
      const v = changes.agency
      if (v && v !== ANY && (group?.agencyId ?? "direct") !== v)
        next.delete("placedBy")
    }
    go(next)
  }

  // With an agency picked, 下单人 lists only that company's people
  const groups = values.agency
    ? people.filter((g) => (g.agencyId ?? "direct") === values.agency)
    : people
  const nameOf = (list: Person[], id?: string) =>
    list.find((p) => p.id === id)?.name
  const allPeople = people.flatMap((g) => g.people)

  const activeCount =
    EXTRA.filter((k) => values[k]).length - (values.from && values.to ? 1 : 0)
  const anyFilters =
    access.agency || access.placedBy || access.assignee || access.dates

  return (
    <div className="grid gap-3" aria-busy={pending}>
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <form
          role="search"
          className="flex gap-2 lg:w-80"
          onSubmit={(e) => {
            e.preventDefault()
            const q = new FormData(e.currentTarget).get("q")?.toString().trim()
            set({ q: q || undefined })
          }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              name="q"
              key={values.q ?? ""}
              defaultValue={values.q ?? ""}
              placeholder={searchText.placeholder}
              aria-label={searchText.label}
              className="ps-9"
            />
          </div>
          <Button type="submit" variant="secondary">
            {searchText.button}
          </Button>
        </form>

        {(anyFilters || exportButton) && (
          <div className="flex gap-2 md:hidden">
            {anyFilters && (
              <Button
                type="button"
                variant="outline"
                aria-expanded={open}
                aria-controls="order-filters"
                onClick={() => setOpen((o) => !o)}
              >
                <ListFilter className="size-4" aria-hidden />
                {t.show}
                {activeCount > 0 && (
                  <span className="rounded-full bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">
                    {activeCount}
                  </span>
                )}
              </Button>
            )}
            {exportButton}
          </div>
        )}

        {anyFilters && (
          <div
            id="order-filters"
            className={cn(
              "flex flex-wrap items-center gap-2 transition-opacity",
              pending && "opacity-70",
              !open && "max-md:hidden"
            )}
          >
            {access.agency && (
              <PillSelect
                label={t.agency}
                value={values.agency}
                display={
                  values.agency === "direct"
                    ? t.direct
                    : nameOf(agencies, values.agency)
                }
                onChange={(v) => set({ agency: v })}
              >
                <SelectItem value={ANY}>{t.any}</SelectItem>
                <SelectItem value="direct">{t.direct}</SelectItem>
                {agencies.length > 0 && <SelectSeparator />}
                {agencies.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </PillSelect>
            )}
            {access.placedBy && (
              <PillSelect
                label={t.placedBy}
                value={values.placedBy}
                display={nameOf(allPeople, values.placedBy)}
                onChange={(v) => set({ placedBy: v })}
              >
                <SelectItem value={ANY}>{t.any}</SelectItem>
                {groups.map((g) =>
                  g.people.length ? (
                    <SelectGroup key={g.agencyId ?? "direct"}>
                      {g.label && <SelectLabel>{g.label}</SelectLabel>}
                      {g.people.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ) : null
                )}
              </PillSelect>
            )}
            {access.assignee && (
              <PillSelect
                label={t.assignee}
                value={values.assignee}
                display={
                  values.assignee === "none"
                    ? t.unassigned
                    : nameOf(assignees, values.assignee)
                }
                onChange={(v) => set({ assignee: v })}
              >
                <SelectItem value={ANY}>{t.any}</SelectItem>
                <SelectItem value="none">{t.unassigned}</SelectItem>
                {assignees.length > 0 && <SelectSeparator />}
                {assignees.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </PillSelect>
            )}
            {access.dates && (
              <DatePill
                t={t}
                lang={lang}
                from={values.from}
                to={values.to}
                onChange={(from, to) => set({ from, to })}
              />
            )}
            {activeCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  const next = new URLSearchParams(values)
                  for (const k of EXTRA) next.delete(k)
                  go(next)
                }}
              >
                <X className="size-4" aria-hidden />
                {t.clear}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const pill = (active: boolean) =>
  cn(
    "h-9 w-auto max-w-64 gap-1.5 rounded-full px-3.5",
    active
      ? "border-primary/40 bg-primary/10 font-medium text-foreground"
      : "text-foreground"
  )

/** A select that reads 「代理公司」 when unset and 「代理公司：枫叶代理」 when set */
function PillSelect({
  label,
  value,
  display,
  onChange,
  children,
}: {
  label: string
  value?: string
  display?: string
  onChange: (v: string) => void
  children: React.ReactNode
}) {
  const active = Boolean(value)
  return (
    <Select value={value ?? ANY} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={pill(active)}>
        <SelectValue>
          <span className="truncate">
            {active ? `${label}：${display ?? "—"}` : label}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  )
}

/** 提交日期: quick ranges (今天 / 本周 / 本月 / 上月) or any from–to */
function DatePill({
  t,
  lang,
  from,
  to,
  onChange,
}: {
  t: OrderFilterText
  lang: string
  from?: string
  to?: string
  onChange: (from?: string, to?: string) => void
}) {
  const today = torontoToday()
  const ranges = presets(today)
  const keys = Object.keys(ranges) as PresetKey[]
  const matched = keys.find((k) => ranges[k][0] === from && ranges[k][1] === to)
  const md = (ymd: string) =>
    new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-CA", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${ymd}T12:00:00Z`))
  const display = matched
    ? t[matched]
    : from && to
      ? `${md(from)} – ${md(to)}`
      : from
        ? t.since.replace("{d}", md(from))
        : to
          ? t.until.replace("{d}", md(to))
          : undefined
  const active = Boolean(from || to)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={t.dates}
          className={cn(pill(active), "font-normal", active && "font-medium")}
        >
          <CalendarDays className="size-4 opacity-60" aria-hidden />
          <span className="truncate">
            {active ? `${t.dates}：${display}` : t.dates}
          </span>
          <ChevronDown className="size-4 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[22rem] max-w-[calc(100vw-2rem)] space-y-4"
      >
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={t.dates}
        >
          {keys.map((k) => (
            <Button
              key={k}
              type="button"
              size="sm"
              variant={matched === k ? "default" : "secondary"}
              aria-pressed={matched === k}
              className="rounded-full"
              onClick={() => onChange(ranges[k][0], ranges[k][1])}
            >
              {t[k]}
            </Button>
          ))}
          {active && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-full"
              onClick={() => onChange(undefined, undefined)}
            >
              {t.allTime}
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="f-from" className="text-xs text-muted-foreground">
              {t.from}
            </Label>
            <Input
              id="f-from"
              type="date"
              value={from ?? ""}
              max={to ?? today}
              className="min-w-0"
              onChange={(e) => onChange(e.target.value || undefined, to)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-to" className="text-xs text-muted-foreground">
              {t.to}
            </Label>
            <Input
              id="f-to"
              type="date"
              value={to ?? ""}
              min={from}
              max={today}
              className="min-w-0"
              onChange={(e) => onChange(from, e.target.value || undefined)}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

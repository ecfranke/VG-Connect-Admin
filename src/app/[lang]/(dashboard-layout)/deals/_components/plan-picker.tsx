"use client"

import { useMemo, useState } from "react"
import { useWatch } from "react-hook-form"
import { Search } from "lucide-react"

import type { PromotionInput } from "@/schemas/catalog-schema"
import type { UseFormReturn } from "react-hook-form"

import { cn } from "@/lib/utils"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { CarrierDot } from "@/components/admin/status-badge"

export type PlanOption = {
  id: string
  kind: "mobile" | "internet"
  title: string
  /** "50 GB · 5G" / "1 Gbps · Fibre" */
  detail: string
  /** Formatted monthly price */
  price: string
  /** Monthly price as a number, for the "from $X" preview */
  amount: number
  carrierId: string
  carrierName: string
  color: string
  published: boolean
}

/** Plans this deal may point at, given its category and carrier */
export function eligiblePlans(
  plans: PlanOption[],
  category: PromotionInput["category"],
  carrierId: PromotionInput["carrierId"]
) {
  return plans.filter(
    (p) =>
      (category === "bundle" || p.kind === category) &&
      (!carrierId || carrierId === "all" || p.carrierId === carrierId)
  )
}

/**
 * "How customers sign up": a standalone deal (general inquiry), or a deal
 * that points at one or more plans (the button becomes "Get started").
 */
export function PlanPicker({
  form,
  plans,
  t,
  kinds,
}: {
  form: UseFormReturn<PromotionInput>
  plans: PlanOption[]
  t: Record<string, string>
  kinds: { mobile: string; internet: string }
}) {
  const c = form.control
  const [mode, category, carrierId, mobileIds, internetIds] = useWatch({
    control: c,
    name: [
      "planMode",
      "category",
      "carrierId",
      "mobilePlanIds",
      "internetPlanIds",
    ],
  })
  const [query, setQuery] = useState("")
  const selected = useMemo(
    () => new Set([...(mobileIds ?? []), ...(internetIds ?? [])]),
    [mobileIds, internetIds]
  )
  const eligible = eligiblePlans(plans, category, carrierId)
  const q = query.trim().toLowerCase()
  const shown = q
    ? eligible.filter((p) =>
        `${p.title} ${p.carrierName} ${p.detail}`.toLowerCase().includes(q)
      )
    : eligible
  const count = eligible.filter((p) => selected.has(p.id)).length
  const error = form.formState.errors.planMode

  function toggle(p: PlanOption, on: boolean) {
    const key = p.kind === "mobile" ? "mobilePlanIds" : "internetPlanIds"
    const now = form.getValues(key) ?? []
    form.setValue(key, on ? [...now, p.id] : now.filter((id) => id !== p.id), {
      shouldDirty: true,
    })
    if (on) form.clearErrors("planMode")
  }

  const groups = (["mobile", "internet"] as const)
    .map((kind) => ({ kind, items: shown.filter((p) => p.kind === kind) }))
    .filter((g) => g.items.length > 0)

  return (
    <div className="grid gap-4">
      <RadioGroup
        value={mode ?? "none"}
        onValueChange={(v) => {
          form.setValue("planMode", v as "none" | "plans", {
            shouldDirty: true,
          })
          form.clearErrors("planMode")
        }}
        className="grid gap-3 sm:grid-cols-2"
        aria-label={t.signupMode}
      >
        {(["none", "plans"] as const).map((v) => (
          <label
            key={v}
            className={cn(
              "flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors",
              (mode ?? "none") === v
                ? "border-primary bg-primary/5"
                : "hover:bg-muted/50"
            )}
          >
            <RadioGroupItem value={v} className="mt-0.5" />
            <span className="grid gap-1">
              <span className="text-sm font-medium">
                {v === "none" ? t.modeNone : t.modePlans}
              </span>
              <span className="text-sm text-muted-foreground">
                {v === "none" ? t.modeNoneHint : t.modePlansHint}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>

      {mode === "plans" && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search
                aria-hidden
                className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlans}
                aria-label={t.searchPlans}
                className="ps-8"
              />
            </div>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t.plansSelected.replace("{n}", String(count))}
            </p>
          </div>

          {eligible.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              {t.noEligiblePlans}
            </p>
          ) : (
            <div className="max-h-[420px] overflow-y-auto rounded-lg border">
              {groups.length === 0 && (
                <p className="p-4 text-sm text-muted-foreground">
                  {t.noPlanMatch}
                </p>
              )}
              {groups.map((g) => (
                <div key={g.kind}>
                  {category === "bundle" && (
                    <p className="sticky top-0 z-10 border-b bg-muted px-4 py-2 text-xs font-medium text-muted-foreground">
                      {kinds[g.kind]}
                    </p>
                  )}
                  <ul className="divide-y">
                    {g.items.map((p) => {
                      const on = selected.has(p.id)
                      return (
                        <li key={p.id}>
                          <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/50">
                            <Checkbox
                              checked={on}
                              onCheckedChange={(v) => toggle(p, v === true)}
                            />
                            <span className="grid min-w-0 flex-1 gap-0.5">
                              <span className="truncate text-sm font-medium">
                                {p.title}
                              </span>
                              <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                                <CarrierDot
                                  color={p.color}
                                  name={p.carrierName}
                                />
                                <span>{p.detail}</span>
                              </span>
                            </span>
                            <span className="shrink-0 text-end text-sm tabular-nums">
                              {p.price}
                              {!p.published && (
                                <span className="block text-xs text-amber-700 dark:text-amber-400">
                                  {t.planHidden}
                                </span>
                              )}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {t.pickPlan}
            </p>
          )}
          <p className="text-sm text-muted-foreground">{t.plansHint}</p>
        </div>
      )}
    </div>
  )
}

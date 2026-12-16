"use client"

import { useRouter } from "next/navigation"
import { deleteCatalogItem, savePromotion } from "@/actions/catalog"
import { useForm } from "react-hook-form"

import type { PromotionInput } from "@/schemas/catalog-schema"
import type { LocaleType } from "@/types"
import type { PlanOption } from "./plan-picker"

import { money } from "@/lib/format"
import { cn } from "@/lib/utils"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Form } from "@/components/ui/form"
import { DeleteButton } from "@/components/admin/delete-button"
import {
  SelectField,
  SwitchField,
  TextField,
  TextareaField,
} from "@/components/admin/fields"
import { PlanFormShell } from "@/components/admin/plan-form-shell"
import { CarrierDot } from "@/components/admin/status-badge"
import { useAction } from "@/components/admin/use-action"
import { PlanPicker, eligiblePlans } from "./plan-picker"

type Dict = {
  deals: Record<string, string>
  plans: Record<string, string>
  common: Record<string, string>
  status: Record<string, string>
}

const EMPTY: PromotionInput = {
  carrierId: "all",
  titleEn: "",
  titleZh: "",
  subtitleEn: "",
  subtitleZh: "",
  highlightEn: "",
  highlightZh: "",
  highlightNoteEn: "",
  highlightNoteZh: "",
  bodyEn: "",
  bodyZh: "",
  category: "mobile",
  ctaLabelEn: "",
  ctaLabelZh: "",
  theme: "light",
  startsAt: "" as never,
  endsAt: "" as never,
  featured: false,
  status: "DRAFT",
  sortOrder: 0,
  planMode: "none",
  mobilePlanIds: [],
  internetPlanIds: [],
}

/** Datetime-local values are Toronto time; send them with the right offset. */
function torontoToIso(value: unknown) {
  if (!value || typeof value !== "string") return ""
  const guess = new Date(`${value}:00Z`)
  const tz = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Toronto",
    timeZoneName: "shortOffset",
  })
    .formatToParts(guess)
    .find((p) => p.type === "timeZoneName")?.value // e.g. "GMT-5"
  const offset = Number((tz ?? "GMT-5").replace("GMT", "") || 0)
  return new Date(guess.getTime() - offset * 3600_000).toISOString()
}

export function DealForm({
  lang,
  id,
  initial,
  carriers,
  plans,
  d,
}: {
  lang: LocaleType
  id?: string
  initial?: PromotionInput
  carriers: { id: string; name: string; color: string }[]
  plans: PlanOption[]
  d: Dict
}) {
  const router = useRouter()
  const form = useForm<PromotionInput>({ defaultValues: initial ?? EMPTY })
  const { pending, execute } = useAction()
  const back = `/${lang}/deals`
  const c = form.control
  const t = d.deals
  const theme = form.watch("theme")
  const title =
    form.watch(lang === "zh" ? "titleZh" : "titleEn") || form.watch("titleEn")
  const subtitle =
    form.watch(lang === "zh" ? "subtitleZh" : "subtitleEn") ||
    form.watch("subtitleEn")
  const highlight =
    form.watch(lang === "zh" ? "highlightZh" : "highlightEn") ||
    form.watch("highlightEn")
  const typedNote =
    form.watch(lang === "zh" ? "highlightNoteZh" : "highlightNoteEn") ||
    form.watch("highlightNoteEn")
  // Same rule as the site: no big text + linked plans = show the plan price
  const [planMode, category, carrierId, mIds, iIds] = form.watch([
    "planMode",
    "category",
    "carrierId",
    "mobilePlanIds",
    "internetPlanIds",
  ])
  const picked = new Set([...(mIds ?? []), ...(iIds ?? [])])
  const linked =
    planMode === "plans"
      ? eligiblePlans(plans, category, carrierId).filter(
          (p) => p.published && picked.has(p.id)
        )
      : []
  const auto =
    !highlight && linked.length > 0
      ? {
          big:
            linked.length > 1
              ? `${t.fromPrefix}${money(Math.min(...linked.map((p) => p.amount)), lang)}${t.fromSuffix}`
              : linked[0].price,
          note:
            linked.length > 1
              ? t.planCount.replace("{n}", String(linked.length))
              : linked[0].detail,
        }
      : undefined
  const highlightNote = auto ? auto.note : typedNote

  return (
    <Form {...form}>
      <form
        id="deal-form"
        noValidate
        className="grid gap-6"
        onSubmit={form.handleSubmit((values) => {
          // Drop plans hidden by the current category / carrier
          const ok = new Set(
            eligiblePlans(plans, values.category, values.carrierId).map(
              (p) => p.id
            )
          )
          return execute(
            () =>
              savePromotion({
                ...values,
                mobilePlanIds: (values.mobilePlanIds ?? []).filter((x) =>
                  ok.has(x)
                ),
                internetPlanIds: (values.internetPlanIds ?? []).filter((x) =>
                  ok.has(x)
                ),
                id,
                startsAt: torontoToIso(values.startsAt),
                endsAt: torontoToIso(values.endsAt),
              }),
            { saved: d.common.saved, error: d.common.error },
            {
              form,
              onSuccess: (r) => {
                if (!id && r.ok && r.id) router.replace(`${back}/${r.id}`)
              },
            }
          )
        })}
      >
        <PlanFormShell
          backHref={back}
          backLabel={t.title}
          title={id ? t.editDeal : t.add}
          formId="deal-form"
          saveLabel={d.common.save}
          pending={pending}
          sections={[
            {
              title: d.plans.basics,
              body: (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      control={c}
                      name="carrierId"
                      label={d.plans.carrier}
                      options={[
                        { value: "all", label: t.allCarriers },
                        ...carriers.map((x) => ({
                          value: x.id,
                          label: <CarrierDot color={x.color} name={x.name} />,
                        })),
                      ]}
                    />
                    <SelectField
                      control={c}
                      name="category"
                      label={t.category}
                      options={[
                        { value: "mobile", label: t.categoryMobile },
                        { value: "internet", label: t.categoryInternet },
                        { value: "bundle", label: t.categoryBundle },
                      ]}
                    />
                    <TextField control={c} name="titleEn" label={t.titleEn} />
                    <TextField control={c} name="titleZh" label={t.titleZh} />
                    <TextField
                      control={c}
                      name="subtitleEn"
                      label={t.subtitleEn}
                    />
                    <TextField
                      control={c}
                      name="subtitleZh"
                      label={t.subtitleZh}
                    />
                    <TextField
                      control={c}
                      name="highlightEn"
                      label={t.highlightEn}
                      hint={t.highlightHint}
                    />
                    <TextField
                      control={c}
                      name="highlightZh"
                      label={t.highlightZh}
                    />
                    <TextField
                      control={c}
                      name="highlightNoteEn"
                      label={t.highlightNoteEn}
                    />
                    <TextField
                      control={c}
                      name="highlightNoteZh"
                      label={t.highlightNoteZh}
                    />
                    <TextareaField
                      control={c}
                      name="bodyEn"
                      label={t.bodyEn}
                      rows={4}
                    />
                    <TextareaField
                      control={c}
                      name="bodyZh"
                      label={t.bodyZh}
                      rows={4}
                    />
                    <TextField
                      control={c}
                      name="ctaLabelEn"
                      label={t.ctaLabelEn}
                    />
                    <TextField
                      control={c}
                      name="ctaLabelZh"
                      label={t.ctaLabelZh}
                    />
                  </div>
                </>
              ),
            },
            {
              title: t.signupMode,
              body: (
                <PlanPicker
                  form={form}
                  plans={plans}
                  t={t}
                  kinds={{
                    mobile: t.categoryMobile,
                    internet: t.categoryInternet,
                  }}
                />
              ),
            },
            {
              title: t.schedule,
              body: (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={c}
                    name="startsAt"
                    label={t.startsAt}
                    type="datetime-local"
                    hint={t.dateHint}
                  />
                  <TextField
                    control={c}
                    name="endsAt"
                    label={t.endsAt}
                    type="datetime-local"
                  />
                </div>
              ),
            },
          ]}
          sidebar={
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {d.plans.visibility}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <SelectField
                    control={c}
                    name="status"
                    label={d.common.status}
                    options={["DRAFT", "PUBLISHED", "ARCHIVED"].map((v) => ({
                      value: v,
                      label: d.status[v],
                    }))}
                  />
                  <SelectField
                    control={c}
                    name="theme"
                    label={t.theme}
                    options={[
                      { value: "light", label: t.themeLight },
                      { value: "dark", label: t.themeDark },
                      { value: "accent", label: t.themeAccent },
                    ]}
                  />
                  <SwitchField
                    control={c}
                    name="featured"
                    label={d.common.featured}
                    hint={d.common.featuredHint}
                  />
                  <TextField
                    control={c}
                    name="sortOrder"
                    label={d.common.sortOrder}
                    type="number"
                    inputMode="numeric"
                  />
                </CardContent>
              </Card>
              {/* Live preview of the public tile */}
              <div
                aria-hidden
                className={cn(
                  "grid min-h-40 place-content-center rounded-2xl p-6 text-center",
                  theme === "dark" && "bg-black text-white",
                  theme === "accent" && "bg-[#0071e3] text-white",
                  theme === "light" && "bg-[#f5f5f7] text-[#1d1d1f]"
                )}
              >
                <p className="text-xl font-semibold tracking-tight">
                  {title || "—"}
                </p>
                {subtitle && (
                  <p className="mt-1 text-sm opacity-80">{subtitle}</p>
                )}
                {(highlight || auto) && (
                  <p className="mt-6 text-4xl font-semibold tracking-tight">
                    {highlight || auto?.big}
                  </p>
                )}
                {highlightNote && (
                  <p className="mt-1 text-xs opacity-80">{highlightNote}</p>
                )}
              </div>
            </>
          }
          footer={
            id ? (
              <DeleteButton
                action={() => deleteCatalogItem({ kind: "promotion", id })}
                t={d.common as never}
                onDone={() => router.replace(back)}
              />
            ) : undefined
          }
        />
      </form>
    </Form>
  )
}

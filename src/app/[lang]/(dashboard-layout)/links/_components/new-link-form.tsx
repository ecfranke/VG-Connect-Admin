"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createLink } from "@/actions/links"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import type { DictionaryType } from "@/lib/get-dictionary"

import { ButtonLoading } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Form } from "@/components/ui/form"
import {
  SelectField,
  TextField,
  TextareaField,
} from "@/components/admin/fields"

type Values = {
  type: "MOBILE" | "INTERNET"
  planId: string
  locale: "zh" | "en"
  firstName: string
  lastName: string
  phone: string
  email: string
  note: string
}
type PlanOption = { id: string; label: string; billing: "PREPAID" | "POSTPAID" }

export function NewLinkForm({
  lang,
  t,
  plans,
  canSend = true,
  replacesId,
  initial,
}: {
  lang: string
  /** Agencies can have sending links switched off: then only 录入订单 */
  canSend?: boolean
  replacesId?: string
  initial?: Partial<Values>
  t: DictionaryType["links"] & {
    common: DictionaryType["common"]
    billing: DictionaryType["billing"]
  }
  plans: Record<"MOBILE" | "INTERNET", PlanOption[]>
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const form = useForm<Values>({
    defaultValues: {
      type: "MOBILE",
      planId: "",
      locale: lang === "en" ? "en" : "zh",
      firstName: "",
      lastName: "",
      phone: "",
      email: "",
      note: "",
      ...initial,
    },
  })
  const [entry, setEntry] = useState(!canSend)
  const c = form.control
  const type = useWatch({ control: c, name: "type" })

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          if (!values.planId)
            return form.setError("planId", { message: t.errPlan })
          start(async () => {
            const r = await createLink({
              ...values,
              selfEntry: entry,
              replacesId,
            })
            if (r.ok) {
              router.push(`/${lang}/links/${r.id}`)
              return
            }
            for (const [k, m] of Object.entries(r.fields ?? {}))
              form.setError(k as keyof Values, {
                message: k === "planId" ? t.errPlan : m?.[0],
              })
            toast.error(
              r.error === "key"
                ? t.errKey
                : r.error === "no_site_url"
                  ? t.errSiteUrl
                  : r.error === "no_links"
                    ? t.errNoLinks
                    : r.error === "not_returned"
                      ? t.errNotReturned
                      : t.common.error
            )
          })
        })}
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t.sectionPlan}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <SelectField
                control={c}
                name="type"
                label={t.type}
                options={[
                  { value: "MOBILE", label: t.types.MOBILE },
                  { value: "INTERNET", label: t.types.INTERNET },
                ]}
              />
              <SelectField
                key={type}
                control={c}
                name="planId"
                label={t.plan}
                placeholder={t.choosePlan}
                options={plans[type].map((p) => ({
                  value: p.id,
                  label: `${p.label} · ${t.billing[p.billing]}`,
                }))}
              />
              <TextareaField
                control={c}
                name="note"
                label={t.note}
                hint={t.noteHint}
                rows={4}
              />
              <SelectField
                control={c}
                name="locale"
                label={t.locale}
                options={[
                  { value: "zh", label: "中文" },
                  { value: "en", label: "English" },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t.sectionCustomer}</CardTitle>
              <CardDescription>{t.sectionCustomerHint}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {/* Chinese: 姓 then 名; English: First then Last */}
              <div className="grid gap-4 sm:grid-cols-2">
                {(lang === "zh"
                  ? (["lastName", "firstName"] as const)
                  : (["firstName", "lastName"] as const)
                ).map((k) => (
                  <TextField key={k} control={c} name={k} label={t[k]} />
                ))}
              </div>
              <TextField
                control={c}
                name="phone"
                label={t.phone}
                type="tel"
                inputMode="tel"
              />
              <TextField
                control={c}
                name="email"
                label={t.email}
                type="email"
                inputMode="email"
                hint={t.emailHint}
              />
            </CardContent>
            <CardFooter className="flex-wrap justify-end gap-2">
              {/* 录入订单: open the same form and fill it in for the customer */}
              <ButtonLoading
                type="submit"
                variant={canSend ? "outline" : "default"}
                isLoading={pending && entry}
                disabled={pending}
                onClick={() => setEntry(true)}
              >
                {t.enterOrder}
              </ButtonLoading>
              {canSend && (
                <ButtonLoading
                  type="submit"
                  isLoading={pending && !entry}
                  disabled={pending}
                  onClick={() => setEntry(false)}
                >
                  {t.create}
                </ButtonLoading>
              )}
            </CardFooter>
          </Card>
        </div>
      </form>
    </Form>
  )
}

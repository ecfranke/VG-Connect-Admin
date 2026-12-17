"use client"

import { useRouter } from "next/navigation"
import { deleteCatalogItem, saveMobilePlan } from "@/actions/catalog"
import { useForm } from "react-hook-form"

import type { MobilePlanInput } from "@/schemas/catalog-schema"
import type { LocaleType } from "@/types"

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

type Dict = {
  plans: Record<string, string>
  common: Record<string, string>
  status: Record<string, string>
  paymentOption: Record<string, string>
  billing: Record<string, string>
}

const EMPTY: MobilePlanInput = {
  carrierId: "",
  billing: "POSTPAID",
  titleEn: "",
  titleZh: "",
  dataEn: "",
  dataZh: "",
  network: "5G",
  paymentOption: "BYOD",
  price: "" as never,
  promoPrice: "",
  promoMonths: "",
  simFee: "",
  esimFee: "",
  contractMonths: "",
  featuresEn: "",
  featuresZh: "",
  badgeEn: "",
  badgeZh: "",
  finePrintEn: "",
  finePrintZh: "",
  featured: false,
  status: "DRAFT",
  sortOrder: 0,
}

export function MobilePlanForm({
  lang,
  id,
  initial,
  carriers,
  d,
}: {
  lang: LocaleType
  id?: string
  initial?: MobilePlanInput
  carriers: { id: string; name: string; color: string; active: boolean }[]
  d: Dict
}) {
  const router = useRouter()
  const form = useForm<MobilePlanInput>({ defaultValues: initial ?? EMPTY })
  const { pending, execute } = useAction()
  const back = `/${lang}/mobile-plans`
  const c = form.control
  const p = d.plans

  return (
    <Form {...form}>
      <form
        id="plan-form"
        noValidate
        className="grid gap-6"
        onSubmit={form.handleSubmit((values) =>
          execute(
            () => saveMobilePlan({ ...values, id }),
            { saved: d.common.saved, error: d.common.error },
            {
              form,
              onSuccess: (r) => {
                if (!id && r.ok && r.id) router.replace(`${back}/${r.id}`)
              },
            }
          )
        )}
      >
        <PlanFormShell
          backHref={back}
          backLabel={p.mobileTitle}
          title={id ? p.editPlan : p.newPlan}
          formId="plan-form"
          saveLabel={d.common.save}
          pending={pending}
          sections={[
            {
              title: p.basics,
              body: (
                <>
                  <SelectField
                    control={c}
                    name="carrierId"
                    label={p.carrier}
                    placeholder={p.selectCarrier}
                    options={carriers.map((x) => ({
                      value: x.id,
                      label: <CarrierDot color={x.color} name={x.name} />,
                    }))}
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField control={c} name="titleEn" label={p.titleEn} />
                    <TextField control={c} name="titleZh" label={p.titleZh} />
                    <TextField
                      control={c}
                      name="dataEn"
                      label={p.dataEn}
                      hint={p.dataHint}
                    />
                    <TextField control={c} name="dataZh" label={p.dataZh} />
                    <SelectField
                      control={c}
                      name="network"
                      label={p.network}
                      options={["5G+", "5G", "4G LTE"].map((v) => ({
                        value: v,
                        label: v,
                      }))}
                    />
                    <SelectField
                      control={c}
                      name="paymentOption"
                      label={p.paymentOption}
                      options={["BYOD", "FINANCING", "PREPAID"].map((v) => ({
                        value: v,
                        label: d.paymentOption[v],
                      }))}
                    />
                    <SelectField
                      control={c}
                      name="billing"
                      label={p.billing}
                      hint={p.billingHint}
                      options={["PREPAID", "POSTPAID"].map((v) => ({
                        value: v,
                        label: d.billing[v],
                      }))}
                    />
                  </div>
                </>
              ),
            },
            {
              title: p.pricing,
              body: (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={c}
                    name="price"
                    label={p.price}
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    prefix="$"
                  />
                  <TextField
                    control={c}
                    name="promoPrice"
                    label={p.promoPrice}
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    prefix="$"
                  />
                  <TextField
                    control={c}
                    name="promoMonths"
                    label={p.promoMonths}
                    hint={p.promoMonthsHint}
                    type="number"
                    inputMode="numeric"
                  />
                  <TextField
                    control={c}
                    name="contractMonths"
                    label={p.contractMonths}
                    hint={p.contractHint}
                    type="number"
                    inputMode="numeric"
                  />
                  <TextField
                    control={c}
                    name="simFee"
                    label={p.simFee}
                    hint={p.planSimFeeHint}
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    prefix="$"
                  />
                  <TextField
                    control={c}
                    name="esimFee"
                    label={p.esimFee}
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    prefix="$"
                  />
                </div>
              ),
            },
            {
              title: p.content,
              body: (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextareaField
                      control={c}
                      name="featuresEn"
                      label={p.featuresEn}
                      hint={d.common.onePerLine}
                      rows={5}
                    />
                    <TextareaField
                      control={c}
                      name="featuresZh"
                      label={p.featuresZh}
                      hint={d.common.onePerLine}
                      rows={5}
                    />
                    <TextField
                      control={c}
                      name="badgeEn"
                      label={p.badgeEn}
                      hint={p.badgeHint}
                    />
                    <TextField control={c} name="badgeZh" label={p.badgeZh} />
                    <TextareaField
                      control={c}
                      name="finePrintEn"
                      label={p.finePrintEn}
                      rows={3}
                    />
                    <TextareaField
                      control={c}
                      name="finePrintZh"
                      label={p.finePrintZh}
                      rows={3}
                    />
                  </div>
                </>
              ),
            },
          ]}
          sidebar={
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{p.visibility}</CardTitle>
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
                  hint={d.common.sortOrderHint}
                  type="number"
                  inputMode="numeric"
                />
              </CardContent>
            </Card>
          }
          footer={
            id ? (
              <DeleteButton
                action={() => deleteCatalogItem({ kind: "mobile", id })}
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

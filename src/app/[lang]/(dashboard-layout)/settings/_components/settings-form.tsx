"use client"

import { saveSiteSettings } from "@/actions/catalog"
import { useForm } from "react-hook-form"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { SiteSettingInput } from "@/schemas/catalog-schema"

import { ButtonLoading } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Form } from "@/components/ui/form"
import { TextField, TextareaField } from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"

export function SettingsForm({
  t,
  initial,
}: {
  t: DictionaryType["settings"] & { common: DictionaryType["common"] }
  initial: SiteSettingInput
}) {
  const form = useForm<SiteSettingInput>({ defaultValues: initial })
  const { pending, execute } = useAction()
  const c = form.control

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) =>
          execute(
            () => saveSiteSettings(values),
            { saved: t.common.saved, error: t.common.error },
            { form }
          )
        )}
      >
        <Card className="max-w-3xl">
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            <TextField control={c} name="storeNameEn" label={t.storeNameEn} />
            <TextField control={c} name="storeNameZh" label={t.storeNameZh} />
            <TextField control={c} name="taglineEn" label={t.taglineEn} />
            <TextField control={c} name="taglineZh" label={t.taglineZh} />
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
            />
            <TextareaField
              control={c}
              name="disclaimerEn"
              label={t.disclaimerEn}
              hint={t.disclaimerHint}
            />
            <TextareaField
              control={c}
              name="disclaimerZh"
              label={t.disclaimerZh}
            />
          </CardContent>
          <CardFooter className="justify-end">
            <ButtonLoading isLoading={pending}>
              {t.common.saveChanges}
            </ButtonLoading>
          </CardFooter>
        </Card>
      </form>
    </Form>
  )
}

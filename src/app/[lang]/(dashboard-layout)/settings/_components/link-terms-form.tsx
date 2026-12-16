"use client"

import { saveLinkTerms } from "@/actions/link-settings"
import { useForm } from "react-hook-form"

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
import { TextareaField } from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"

type Values = { linkTermsZh: string; linkTermsEn: string }

/** Terms customers accept on a staff link. Empty = the built-in default. */
export function LinkTermsForm({
  t,
  initial,
  defaults,
}: {
  t: DictionaryType["linkSettings"] & { common: DictionaryType["common"] }
  initial: Values
  defaults: Values
}) {
  const form = useForm<Values>({ defaultValues: initial })
  const { pending, execute } = useAction()
  const c = form.control
  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) =>
          execute(
            () => saveLinkTerms(values),
            { saved: t.common.saved, error: t.common.error },
            { form }
          )
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle>{t.termsTitle}</CardTitle>
            <CardDescription>{t.termsSubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <TextareaField
              control={c}
              name="linkTermsZh"
              label={t.termsZh}
              rows={8}
              placeholder={defaults.linkTermsZh}
            />
            <TextareaField
              control={c}
              name="linkTermsEn"
              label={t.termsEn}
              rows={8}
              placeholder={defaults.linkTermsEn}
              hint={t.termsHint}
            />
          </CardContent>
          <CardFooter className="justify-between gap-3">
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => {
                form.setValue("linkTermsZh", defaults.linkTermsZh, {
                  shouldDirty: true,
                })
                form.setValue("linkTermsEn", defaults.linkTermsEn, {
                  shouldDirty: true,
                })
              }}
            >
              {t.termsFillDefault}
            </button>
            <ButtonLoading isLoading={pending}>
              {t.common.saveChanges}
            </ButtonLoading>
          </CardFooter>
        </Card>
      </form>
    </Form>
  )
}

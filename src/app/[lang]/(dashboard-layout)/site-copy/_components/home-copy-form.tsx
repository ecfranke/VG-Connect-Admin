"use client"

import { saveHomeCopy } from "@/actions/catalog"
import { useForm, useWatch } from "react-hook-form"
import { ExternalLink, RotateCcw } from "lucide-react"

import type { HomeCopyKey } from "@/data/home-copy"

import {
  HOME_COPY_DEFAULTS,
  HOME_COPY_GROUPS,
  LONG_KEYS,
  maxLength,
} from "@/data/home-copy"

import { Button, ButtonLoading } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/components/admin/use-action"

type Lang = "zh" | "en"
type Values = Record<Lang, Record<HomeCopyKey, string>>

export type HomeCopyText = {
  zh: string
  en: string
  reset: string
  resetHint: string
  save: string
  unsaved: string
  viewSite: string
  saved: string
  error: string
  groups: Record<string, { title: string; hint?: string }>
  fields: Record<HomeCopyKey, string>
  hints: Partial<Record<HomeCopyKey, string>>
}

/**
 * 官网文案: every home page text in Chinese and English side by side. The
 * grey text in each box is the website's default, used while it's empty.
 */
export function HomeCopyForm({
  t,
  initial,
  siteUrl,
}: {
  t: HomeCopyText
  initial: Values
  siteUrl?: string
}) {
  const form = useForm<Values>({ defaultValues: initial })
  const { pending, execute } = useAction()
  const values = useWatch({ control: form.control })
  const dirty = form.formState.isDirty

  const resetRow = (k: HomeCopyKey) => {
    for (const l of ["zh", "en"] as Lang[])
      form.setValue(`${l}.${k}`, "", { shouldDirty: true })
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((v) =>
        execute(
          () => saveHomeCopy(v),
          { saved: t.saved, error: t.error },
          {
            form,
            // The saved values become the new baseline (no "unsaved" left)
            onSuccess: () => form.reset(v),
          }
        )
      )}
    >
      {HOME_COPY_GROUPS.map((g) => (
        <Card key={g.id}>
          <CardHeader>
            <CardTitle className="text-base">{t.groups[g.id]?.title}</CardTitle>
            {t.groups[g.id]?.hint && (
              <CardDescription>{t.groups[g.id]?.hint}</CardDescription>
            )}
          </CardHeader>
          <CardContent className="grid gap-6">
            {g.keys.map((k) => {
              const changed = Boolean(values.zh?.[k] || values.en?.[k])
              const long = LONG_KEYS.includes(k)
              return (
                <fieldset key={k} className="grid gap-2">
                  <div className="flex min-h-8 items-center justify-between gap-3">
                    <legend className="text-sm font-medium">
                      {t.fields[k]}
                    </legend>
                    {changed && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-muted-foreground"
                        title={t.resetHint}
                        onClick={() => resetRow(k)}
                      >
                        <RotateCcw className="size-3.5" aria-hidden />
                        {t.reset}
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {(["zh", "en"] as Lang[]).map((l) => {
                      const id = `${l}-${k}`
                      const common = {
                        id,
                        maxLength: maxLength(k),
                        placeholder: HOME_COPY_DEFAULTS[l][k],
                        lang: l === "zh" ? "zh-CN" : "en",
                        "aria-label": `${t.fields[k]}（${t[l]}）`,
                        ...form.register(`${l}.${k}`),
                      }
                      return (
                        <div key={l} className="grid gap-1">
                          <label
                            htmlFor={id}
                            className="text-xs text-muted-foreground"
                          >
                            {t[l]}
                          </label>
                          {long ? (
                            <Textarea rows={2} {...common} />
                          ) : (
                            <Input {...common} />
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {t.hints[k] && (
                    <p className="text-xs text-muted-foreground">
                      {t.hints[k]}
                    </p>
                  )}
                </fieldset>
              )
            })}
          </CardContent>
        </Card>
      ))}

      <div className="sticky bottom-0 z-20 -mx-4 -mb-4 flex items-center justify-end gap-3 border-t bg-background/85 px-4 py-3 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 md:-mx-6 md:-mb-6 md:px-6">
        {dirty && (
          <span className="me-auto text-sm text-muted-foreground" role="status">
            {t.unsaved}
          </span>
        )}
        {siteUrl && (
          <Button asChild variant="ghost">
            <a href={siteUrl} target="_blank" rel="noreferrer">
              {t.viewSite}
              <ExternalLink className="size-4" aria-hidden />
            </a>
          </Button>
        )}
        <ButtonLoading type="submit" isLoading={pending} disabled={!dirty}>
          {t.save}
        </ButtonLoading>
      </div>
    </form>
  )
}

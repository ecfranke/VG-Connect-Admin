"use client"

import { useState, useTransition } from "react"
import { useParams } from "next/navigation"
import {
  checkSenderDns,
  saveEmailSettings,
  sendTestEmail,
} from "@/actions/link-settings"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import type { DnsReport } from "@/lib/email-dns"
import type { DictionaryType } from "@/lib/get-dictionary"

import { Button, ButtonLoading } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Form } from "@/components/ui/form"
import { SelectField, SwitchField, TextField } from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"
import { DnsReportView } from "./dns-report"

export type EmailValues = {
  smtpProvider: "OFF" | "GMAIL" | "M365" | "CUSTOM"
  smtpHost: string
  smtpPort: number | ""
  smtpSecure: boolean
  smtpUser: string
  smtpPass: string
  smtpFromName: string
  smtpFrom: string
}

/** Outgoing email for customer links: Gmail, Microsoft 365 or any SMTP */
export function EmailSettingsForm({
  t,
  initial,
  hasPassword,
  ownerEmail,
}: {
  t: DictionaryType["linkSettings"] & { common: DictionaryType["common"] }
  initial: EmailValues
  hasPassword: boolean
  ownerEmail: string
}) {
  const form = useForm<EmailValues>({ defaultValues: initial })
  const { pending, execute } = useAction()
  const [testing, startTest] = useTransition()
  const [checking, startCheck] = useTransition()
  const [report, setReport] = useState<DnsReport | null>(null)
  const { lang } = useParams<{ lang: string }>()
  const c = form.control
  const provider = useWatch({ control: c, name: "smtpProvider" })
  const saved = initial.smtpProvider !== "OFF" && hasPassword

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) =>
          execute(
            () => saveEmailSettings(values),
            {
              saved: t.common.saved,
              error: t.common.error,
              errors: {
                key: t.errKey,
                smtp_private: t.errSmtpPrivate,
                smtp_port: t.errSmtpPort,
                smtp_dns: t.errSmtpDns,
              },
            },
            { form, onSuccess: () => form.setValue("smtpPass", "") }
          )
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle>{t.emailTitle}</CardTitle>
            <CardDescription>{t.emailSubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <SelectField
                control={c}
                name="smtpProvider"
                label={t.provider}
                options={[
                  { value: "OFF", label: t.providers.OFF },
                  { value: "GMAIL", label: t.providers.GMAIL },
                  { value: "M365", label: t.providers.M365 },
                  { value: "CUSTOM", label: t.providers.CUSTOM },
                ]}
                hint={
                  provider === "GMAIL"
                    ? t.gmailHint
                    : provider === "M365"
                      ? t.m365Hint
                      : undefined
                }
              />
            </div>
            {provider !== "OFF" && (
              <>
                {provider === "CUSTOM" && (
                  <>
                    <TextField control={c} name="smtpHost" label={t.host} />
                    <TextField
                      control={c}
                      name="smtpPort"
                      label={t.port}
                      inputMode="numeric"
                    />
                    <div className="sm:col-span-2">
                      <SwitchField
                        control={c}
                        name="smtpSecure"
                        label={t.secure}
                        hint={t.secureHint}
                      />
                    </div>
                  </>
                )}
                <TextField
                  control={c}
                  name="smtpUser"
                  label={t.user}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                />
                <TextField
                  control={c}
                  name="smtpPass"
                  label={t.password}
                  type="password"
                  autoComplete="new-password"
                  placeholder={hasPassword ? t.passwordKept : ""}
                  hint={t.passwordHint}
                />
                <TextField
                  control={c}
                  name="smtpFromName"
                  label={t.fromName}
                  placeholder="VG Connect"
                />
                <TextField
                  control={c}
                  name="smtpFrom"
                  label={t.fromAddress}
                  type="email"
                  inputMode="email"
                  hint={t.fromAddressHint}
                />
              </>
            )}
          </CardContent>
          {report && (
            <CardContent>
              <DnsReportView report={report} t={t} />
            </CardContent>
          )}
          <CardFooter className="flex-wrap justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!saved || checking || form.formState.isDirty}
                onClick={() =>
                  startCheck(async () => {
                    const r = await checkSenderDns()
                    if (r.ok) setReport(r.report)
                    else toast.error(t.errNotConfigured)
                  })
                }
              >
                {t.checkDns}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!saved || testing || form.formState.isDirty}
                title={form.formState.isDirty ? t.saveFirst : undefined}
                onClick={() =>
                  startTest(async () => {
                    const r = await sendTestEmail(lang)
                    if (r.ok)
                      toast.success(t.testSent.replace("{to}", ownerEmail))
                    else
                      toast.error(
                        r.error === "auth"
                          ? t.errAuth
                          : r.error === "not_configured"
                            ? t.errNotConfigured
                            : t.errSend
                      )
                  })
                }
              >
                {t.sendTest}
              </Button>
            </div>
            <ButtonLoading isLoading={pending}>
              {t.common.saveChanges}
            </ButtonLoading>
          </CardFooter>
        </Card>
      </form>
    </Form>
  )
}

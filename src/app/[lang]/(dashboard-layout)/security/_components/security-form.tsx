"use client"

import { useState } from "react"
import { saveSecuritySettings } from "@/actions/security"
import { AlertTriangle } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"

import { cn } from "@/lib/utils"

import { ButtonLoading } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useAction } from "@/components/admin/use-action"

type Settings = {
  ipLoginLimitEnabled: boolean
  twoFactorEnabled: boolean
  totpEnabled: boolean
  passkeyEnabled: boolean
  requireOwner: boolean
  requireStaff: boolean
  requireAgency: boolean
  requireProcessor: boolean
}

function Row({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
  warning,
}: {
  id: string
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
  warning?: string
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-6 py-3",
        disabled && "opacity-60"
      )}
    >
      <div className="grid gap-1">
        <label htmlFor={id} className="text-sm font-medium leading-none">
          {label}
        </label>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        {warning && (
          <p className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {warning}
          </p>
        )}
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  )
}

export function SecurityForm({
  t,
  initial,
  passkeyReady,
  behindProxy,
}: {
  t: DictionaryType["security"] & { common: DictionaryType["common"] }
  initial: Settings
  passkeyReady: boolean
  behindProxy: boolean
}) {
  const [s, setS] = useState<Settings>(initial)
  const { pending, execute } = useAction()
  const set = (k: keyof Settings) => (v: boolean) =>
    setS((prev) => ({ ...prev, [k]: v }))

  const methodOn = s.twoFactorEnabled && (s.totpEnabled || s.passkeyEnabled)
  const requiring =
    s.requireOwner || s.requireStaff || s.requireAgency || s.requireProcessor
  const invalid = requiring && !methodOn

  return (
    <form
      className="grid items-start gap-4 lg:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        execute(() => saveSecuritySettings(s), {
          saved: t.common.saved,
          error: t.common.error,
          errors: { needs_method: t.needsMethod },
        })
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.loginSection}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          <Row
            id="ip"
            label={t.ipLimit}
            hint={t.ipLimitHint}
            checked={s.ipLoginLimitEnabled}
            onChange={set("ipLoginLimitEnabled")}
            warning={
              s.ipLoginLimitEnabled && !behindProxy
                ? t.ipLimitNeedsProxy
                : undefined
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.twoFactorSection}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          <Row
            id="two-factor"
            label={t.twoFactor}
            hint={t.twoFactorHint}
            checked={s.twoFactorEnabled}
            onChange={set("twoFactorEnabled")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.methodsSection}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          <Row
            id="totp"
            label={t.totp}
            hint={t.totpHint}
            checked={s.totpEnabled}
            disabled={!s.twoFactorEnabled}
            onChange={set("totpEnabled")}
          />
          <Row
            id="passkey"
            label={t.passkey}
            hint={t.passkeyHint}
            checked={s.passkeyEnabled}
            disabled={!s.twoFactorEnabled}
            onChange={set("passkeyEnabled")}
            warning={
              s.passkeyEnabled && !passkeyReady
                ? t.passkeyNeedsHttps
                : undefined
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.requireSection}</CardTitle>
          <CardDescription>{t.requireHint}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <Row
            id="req-owner"
            label={t.requireOwner}
            checked={s.requireOwner}
            disabled={!methodOn}
            onChange={set("requireOwner")}
            warning={s.requireOwner ? t.ownerWarning : undefined}
          />
          <Row
            id="req-staff"
            label={t.requireStaff}
            checked={s.requireStaff}
            disabled={!methodOn}
            onChange={set("requireStaff")}
          />
          <Row
            id="req-agency"
            label={t.requireAgency}
            checked={s.requireAgency}
            disabled={!methodOn}
            onChange={set("requireAgency")}
          />
          <Row
            id="req-processor"
            label={t.requireProcessor}
            checked={s.requireProcessor}
            disabled={!methodOn}
            onChange={set("requireProcessor")}
          />
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            role={invalid ? "alert" : undefined}
            className={cn(
              "text-sm",
              invalid ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {invalid ? t.needsMethod : ""}
          </p>
          <ButtonLoading isLoading={pending} disabled={invalid}>
            {t.common.saveChanges}
          </ButtonLoading>
        </CardFooter>
      </Card>
    </form>
  )
}

"use client"

import { useState, useTransition } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import {
  accountPasskeyOptions,
  accountPasskeyVerify,
  accountRemoveMethod,
  accountTotpConfirm,
  accountTotpStart,
} from "@/actions/security"
import { startRegistration } from "@simplewebauthn/browser"
import { toast } from "sonner"
import { Fingerprint, KeyRound, ShieldCheck, Smartphone } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"

import { Button, ButtonLoading } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type T = DictionaryType["account"] & {
  auth: DictionaryType["auth"]
  common: DictionaryType["common"]
}

type Passkey = {
  id: string
  name: string
  created: string
  lastUsed: string | null
}

export function AccountMethods({
  t,
  profile,
  twoFactorOn,
  required,
  allowed,
  totpEnabled,
  passkeys,
}: {
  t: T
  profile: { name: string; email: string; role: string }
  twoFactorOn: boolean
  required: boolean
  allowed: { totp: boolean; passkey: boolean }
  totpEnabled: boolean
  passkeys: Passkey[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [totpSetup, setTotpSetup] = useState<{
    token: string
    secret: string
    qr: string
  } | null>(null)
  const [removing, setRemoving] = useState<{
    kind: "totp" | "passkey"
    id?: string
    label: string
  } | null>(null)
  const [pkName, setPkName] = useState(t.auth.passkeyNameDefault)

  const errorText = (code: string) =>
    ({
      bad_code: t.auth.badCode,
      expired: t.auth.expired,
      passkey_failed: t.auth.passkeyFailed,
      wrong_password: t.auth.invalid,
      last_method: t.lastMethod,
      disabled: t.methodDisabled,
    })[code] ?? t.common.error

  function run(fn: () => Promise<void>) {
    startTransition(async () => {
      try {
        await fn()
      } catch (e) {
        const name = (e as Error)?.name
        toast.error(
          name === "NotAllowedError" || name === "AbortError"
            ? t.auth.passkeyFailed
            : t.auth.passkeyUnsupported
        )
      }
    })
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">{profile.name}</CardTitle>
          <CardDescription>
            {profile.email} · {profile.role}
          </CardDescription>
        </CardHeader>
      </Card>

      {!twoFactorOn || (!allowed.totp && !allowed.passkey) ? (
        <Card className="lg:col-span-2">
          <CardContent className="flex items-start gap-3 pt-6 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t.twoFactorOff}
          </CardContent>
        </Card>
      ) : (
        <>
          {required && (
            <p className="flex items-center gap-2 text-sm lg:col-span-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              {t.required}
            </p>
          )}

          {/* Authenticator app */}
          <Card
            className={!allowed.totp && !totpEnabled ? "hidden" : undefined}
          >
            <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
              <div className="flex items-center gap-3">
                <Smartphone
                  className="size-5 text-muted-foreground"
                  aria-hidden
                />
                <div>
                  <CardTitle className="text-base">{t.totpTitle}</CardTitle>
                  <CardDescription>
                    {!allowed.totp
                      ? t.methodDisabled
                      : totpEnabled
                        ? t.totpOn
                        : t.totpOff}
                  </CardDescription>
                </div>
              </div>
              {totpEnabled ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRemoving({ kind: "totp", label: t.totpTitle })
                  }
                >
                  {t.totpRemove}
                </Button>
              ) : (
                <ButtonLoading
                  size="sm"
                  isLoading={pending && !totpSetup}
                  onClick={() =>
                    run(async () => {
                      const r = await accountTotpStart()
                      if (!r.ok) return void toast.error(errorText(r.error))
                      setTotpSetup({
                        token: r.token,
                        secret: r.secret,
                        qr: r.qr,
                      })
                    })
                  }
                >
                  {t.totpSetUp}
                </ButtonLoading>
              )}
            </CardHeader>
          </Card>

          {/* Passkeys */}
          <Card
            className={
              !allowed.passkey && passkeys.length === 0 ? "hidden" : undefined
            }
          >
            <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
              <div className="flex items-center gap-3">
                <Fingerprint
                  className="size-5 text-muted-foreground"
                  aria-hidden
                />
                <div>
                  <CardTitle className="text-base">{t.passkeysTitle}</CardTitle>
                  {!allowed.passkey && (
                    <CardDescription>{t.methodDisabled}</CardDescription>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4">
              {passkeys.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.noPasskeys}</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {passkeys.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-4 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {p.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {t.added} {p.created}
                          {p.lastUsed && ` · ${t.lastUsed} ${p.lastUsed}`}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() =>
                          setRemoving({
                            kind: "passkey",
                            id: p.id,
                            label: p.name,
                          })
                        }
                      >
                        {t.remove}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {allowed.passkey && (
                <form
                  className="flex flex-col gap-2 sm:flex-row sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault()
                    run(async () => {
                      const o = await accountPasskeyOptions()
                      if (!o.ok) return void toast.error(errorText(o.error))
                      const response = await startRegistration({
                        optionsJSON: o.options,
                      })
                      const r = await accountPasskeyVerify(
                        o.token,
                        response,
                        pkName
                      )
                      if (!r.ok) return void toast.error(errorText(r.error))
                      toast.success(t.enabled)
                      router.refresh()
                    })
                  }}
                >
                  <div className="grid flex-1 gap-2">
                    <Label htmlFor="pk-name">{t.auth.passkeyName}</Label>
                    <Input
                      id="pk-name"
                      value={pkName}
                      maxLength={40}
                      onChange={(e) => setPkName(e.target.value)}
                    />
                  </div>
                  <ButtonLoading isLoading={pending && !totpSetup && !removing}>
                    <KeyRound className="me-2 size-4" aria-hidden />
                    {t.addPasskey}
                  </ButtonLoading>
                </form>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* TOTP setup */}
      <Dialog open={!!totpSetup} onOpenChange={(o) => !o && setTotpSetup(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.totpTitle}</DialogTitle>
            <DialogDescription>{t.auth.enrollTotpStep1}</DialogDescription>
          </DialogHeader>
          {totpSetup && (
            <form
              id="totp-setup"
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                const code = String(
                  new FormData(e.currentTarget).get("code") ?? ""
                )
                run(async () => {
                  const r = await accountTotpConfirm({
                    token: totpSetup.token,
                    code,
                  })
                  if (!r.ok) return void toast.error(errorText(r.error))
                  setTotpSetup(null)
                  toast.success(t.enabled)
                  router.refresh()
                })
              }}
            >
              <div className="grid place-items-center rounded-lg border bg-white p-3">
                <Image
                  src={totpSetup.qr}
                  alt="QR code"
                  width={180}
                  height={180}
                  unoptimized
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {t.auth.enrollTotpManual}{" "}
                <code className="select-all break-all rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                  {totpSetup.secret.match(/.{1,4}/g)?.join(" ")}
                </code>
              </p>
              <div className="grid gap-2">
                <Label htmlFor="acct-code">{t.auth.enrollTotpStep2}</Label>
                <Input
                  id="acct-code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]{6,7}"
                  maxLength={7}
                  required
                  className="text-center font-mono text-lg tracking-[0.4em]"
                />
              </div>
            </form>
          )}
          <DialogFooter>
            <ButtonLoading form="totp-setup" isLoading={pending}>
              {t.auth.verifyCode}
            </ButtonLoading>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove a method: needs the password again */}
      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t.remove} · {removing?.label}
            </DialogTitle>
            <DialogDescription>{t.confirmPassword}</DialogDescription>
          </DialogHeader>
          <form
            id="remove-method"
            onSubmit={(e) => {
              e.preventDefault()
              if (!removing) return
              const password = String(
                new FormData(e.currentTarget).get("password") ?? ""
              )
              run(async () => {
                const r = await accountRemoveMethod({
                  kind: removing.kind,
                  passkeyId: removing.id,
                  password,
                })
                if (!r.ok) return void toast.error(errorText(r.error))
                setRemoving(null)
                toast.success(t.removed)
                router.refresh()
              })
            }}
          >
            <Label htmlFor="remove-pw" className="sr-only">
              {t.auth.password}
            </Label>
            <Input
              id="remove-pw"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={200}
            />
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              {t.common.cancel}
            </Button>
            <ButtonLoading
              form="remove-method"
              variant="destructive"
              isLoading={pending}
            >
              {t.remove}
            </ButtonLoading>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

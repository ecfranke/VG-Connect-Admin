"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import Image from "next/image"
import { useParams, useSearchParams } from "next/navigation"
import {
  enrollPasskeyOptions,
  enrollPasskeyVerify,
  enrollTotpConfirm,
  enrollTotpStart,
  passkeyLoginOptions,
  passkeyLoginVerify,
  startLogin,
  verifyTotpLogin,
} from "@/actions/login"
import { startAuthentication, startRegistration } from "@simplewebauthn/browser"
import { signIn } from "next-auth/react"
import { Fingerprint, KeyRound, ShieldCheck } from "lucide-react"

import type { LoginError } from "@/actions/login"
import type { DictionaryType } from "@/lib/get-dictionary"
import type { LocaleType } from "@/types"

import { Button, ButtonLoading } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Methods = { totp: boolean; passkey: boolean }
type Step =
  | { kind: "password" }
  | { kind: "verify"; token: string; methods: Methods }
  | { kind: "enroll"; token: string; methods: Methods }

// Only allow redirects back into this app (prevents open-redirect abuse)
function safeRedirect(value: string | null, locale: LocaleType) {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value
  return `/${locale}`
}

export function SignInForm({ t }: { t: DictionaryType["auth"] }) {
  const params = useParams()
  const searchParams = useSearchParams()
  const locale = params.lang as LocaleType
  const [step, setStep] = useState<Step>({ kind: "password" })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const messages: Record<LoginError, string> = {
    invalid: t.invalid,
    locked: t.locked,
    ip_blocked: t.ipBlocked,
    expired: t.expired,
    bad_code: t.badCode,
    passkey_failed: t.passkeyFailed,
    server: t.failed,
  }

  function fail(code: LoginError) {
    setError(messages[code] ?? t.failed)
    if (code === "expired" || code === "ip_blocked")
      setStep({ kind: "password" })
  }

  /** Last step: exchange the finished ticket for a session */
  async function finish(token: string) {
    const result = await signIn("credentials", { redirect: false, token })
    if (!result || result.error) {
      fail("expired")
      return
    }
    // Full page load so no cached pre-login redirect is reused
    window.location.assign(safeRedirect(searchParams.get("redirectTo"), locale))
  }

  function run(fn: () => Promise<void>) {
    setError(null)
    startTransition(async () => {
      try {
        await fn()
      } catch (e) {
        // User cancelled the passkey prompt, or the browser can't do WebAuthn
        const name = (e as Error)?.name
        setError(
          name === "NotAllowedError" || name === "AbortError"
            ? t.passkeyFailed
            : t.passkeyUnsupported
        )
      }
    })
  }

  return (
    <div className="grid gap-6">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {step.kind === "password" && (
        <PasswordStep
          t={t}
          pending={pending}
          onSubmit={(email, password) =>
            run(async () => {
              const r = await startLogin({ email, password })
              if (!r.ok) return fail(r.error)
              if (r.next === "done") return finish(r.token)
              setStep({ kind: r.next, token: r.token, methods: r.methods })
            })
          }
        />
      )}

      {step.kind === "verify" && (
        <VerifyStep
          t={t}
          pending={pending}
          methods={step.methods}
          onCode={(code) =>
            run(async () => {
              const r = await verifyTotpLogin({ token: step.token, code })
              if (!r.ok) return fail(r.error)
              await finish(step.token)
            })
          }
          onPasskey={() =>
            run(async () => {
              const o = await passkeyLoginOptions(step.token)
              if (!o.ok) return fail(o.error)
              const response = await startAuthentication({
                optionsJSON: o.options,
              })
              const r = await passkeyLoginVerify(step.token, response)
              if (!r.ok) return fail(r.error)
              await finish(step.token)
            })
          }
          onBack={() => setStep({ kind: "password" })}
        />
      )}

      {step.kind === "enroll" && (
        <EnrollStep
          t={t}
          pending={pending}
          methods={step.methods}
          startTotp={() => enrollTotpStart(step.token)}
          onTotpCode={(code) =>
            run(async () => {
              const r = await enrollTotpConfirm({ token: step.token, code })
              if (!r.ok) return fail(r.error)
              await finish(step.token)
            })
          }
          onPasskey={(name) =>
            run(async () => {
              const o = await enrollPasskeyOptions(step.token)
              if (!o.ok) return fail(o.error)
              const response = await startRegistration({
                optionsJSON: o.options,
              })
              const r = await enrollPasskeyVerify(step.token, response, name)
              if (!r.ok) return fail(r.error)
              await finish(step.token)
            })
          }
          onError={fail}
          onBack={() => setStep({ kind: "password" })}
        />
      )}
    </div>
  )
}

/* ── Step views ──────────────────────────────────────────────────────────── */

function PasswordStep({
  t,
  pending,
  onSubmit,
}: {
  t: DictionaryType["auth"]
  pending: boolean
  onSubmit: (email: string, password: string) => void
}) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(email, password)
        setPassword("")
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="email">{t.email}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoFocus
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t.password}</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <ButtonLoading isLoading={pending} disabled={pending} className="mt-2">
        {t.submit}
      </ButtonLoading>
    </form>
  )
}

function CodeInput({
  id,
  label,
  autoFocus,
}: {
  id: string
  label: string
  autoFocus?: boolean
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        autoFocus={autoFocus}
        className="text-center font-mono text-lg tracking-[0.4em]"
      />
    </div>
  )
}

function VerifyStep({
  t,
  pending,
  methods,
  onCode,
  onPasskey,
  onBack,
}: {
  t: DictionaryType["auth"]
  pending: boolean
  methods: Methods
  onCode: (code: string) => void
  onPasskey: () => void
  onBack: () => void
}) {
  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3">
        <ShieldCheck
          className="mt-0.5 size-5 shrink-0 text-primary"
          aria-hidden
        />
        <div>
          <h2 className="font-semibold">{t.verifyTitle}</h2>
          <p className="text-sm text-muted-foreground">{t.verifyDescription}</p>
        </div>
      </div>

      {methods.passkey && (
        <Button
          type="button"
          variant={methods.totp ? "outline" : "default"}
          onClick={onPasskey}
          disabled={pending}
        >
          <Fingerprint className="me-2 size-4" aria-hidden />
          {t.usePasskey}
        </Button>
      )}

      {methods.passkey && methods.totp && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {t.or}
          <span className="h-px flex-1 bg-border" />
        </div>
      )}

      {methods.totp && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            const code = new FormData(e.currentTarget).get("code")
            onCode(String(code ?? ""))
          }}
        >
          <CodeInput
            id="totp"
            label={t.codeLabel}
            autoFocus={!methods.passkey}
          />
          <ButtonLoading isLoading={pending} disabled={pending}>
            {t.verifyCode}
          </ButtonLoading>
        </form>
      )}

      <Button
        type="button"
        variant="link"
        className="h-auto justify-self-start p-0 text-muted-foreground"
        onClick={onBack}
      >
        {t.back}
      </Button>
    </div>
  )
}

function EnrollStep({
  t,
  pending,
  methods,
  startTotp,
  onTotpCode,
  onPasskey,
  onError,
  onBack,
}: {
  t: DictionaryType["auth"]
  pending: boolean
  methods: Methods
  startTotp: () => Promise<
    { ok: true; secret: string; qr: string } | { ok: false; error: LoginError }
  >
  onTotpCode: (code: string) => void
  onPasskey: (name: string) => void
  onError: (e: LoginError) => void
  onBack: () => void
}) {
  const [tab, setTab] = useState<"totp" | "passkey">(
    methods.totp ? "totp" : "passkey"
  )
  const [totp, setTotp] = useState<{ secret: string; qr: string } | null>(null)
  const [name, setName] = useState(t.passkeyNameDefault)
  const loaded = useRef(false)

  useEffect(() => {
    if (tab !== "totp" || loaded.current) return
    loaded.current = true
    startTotp().then((r) =>
      r.ok ? setTotp({ secret: r.secret, qr: r.qr }) : onError(r.error)
    )
  }, [tab, startTotp, onError])

  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3">
        <ShieldCheck
          className="mt-0.5 size-5 shrink-0 text-primary"
          aria-hidden
        />
        <div>
          <h2 className="font-semibold">{t.enrollTitle}</h2>
          <p className="text-sm text-muted-foreground">{t.enrollDescription}</p>
        </div>
      </div>

      {methods.totp && methods.passkey && (
        <div
          role="tablist"
          className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
        >
          {(["totp", "passkey"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={
                "rounded-md px-3 py-1.5 text-sm transition-colors " +
                (tab === k
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              {k === "totp" ? t.enrollTotpTab : t.enrollPasskeyTab}
            </button>
          ))}
        </div>
      )}

      {tab === "totp" && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            onTotpCode(String(new FormData(e.currentTarget).get("code") ?? ""))
          }}
        >
          <p className="text-sm">{t.enrollTotpStep1}</p>
          <div className="grid place-items-center rounded-lg border bg-white p-3">
            {totp ? (
              <Image
                src={totp.qr}
                alt="QR code"
                width={180}
                height={180}
                unoptimized
              />
            ) : (
              <div className="size-[180px] animate-pulse rounded bg-muted" />
            )}
          </div>
          {totp && (
            <p className="text-xs text-muted-foreground">
              {t.enrollTotpManual}{" "}
              <code className="select-all break-all rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                {totp.secret.match(/.{1,4}/g)?.join(" ")}
              </code>
            </p>
          )}
          <CodeInput id="enroll-code" label={t.enrollTotpStep2} />
          <ButtonLoading isLoading={pending} disabled={pending || !totp}>
            {t.enrollConfirm}
          </ButtonLoading>
        </form>
      )}

      {tab === "passkey" && (
        <div className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            {t.enrollPasskeyDescription}
          </p>
          <div className="grid gap-2">
            <Label htmlFor="pk-name">{t.passkeyName}</Label>
            <Input
              id="pk-name"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button
            type="button"
            onClick={() => onPasskey(name)}
            disabled={pending}
          >
            <KeyRound className="me-2 size-4" aria-hidden />
            {t.createPasskey}
          </Button>
        </div>
      )}

      <Button
        type="button"
        variant="link"
        className="h-auto justify-self-start p-0 text-muted-foreground"
        onClick={onBack}
      >
        {t.back}
      </Button>
    </div>
  )
}

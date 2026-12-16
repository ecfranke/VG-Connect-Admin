"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { emailLink, revokeLink, shareLink } from "@/actions/links"
import { toast } from "sonner"
import { Check, Copy, Mail } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type T = DictionaryType["links"] & { common: DictionaryType["common"] }

function useMinutesLeft(expiresAt: string) {
  const [left, setLeft] = useState(() =>
    Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 60000))
  )
  useEffect(() => {
    const t = setInterval(
      () =>
        setLeft(
          Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 60000))
        ),
      15000
    )
    return () => clearInterval(t)
  }, [expiresAt])
  return left
}

export function ShareCard({
  id,
  lang,
  status,
  expiresAt,
  defaultEmail,
  emailOn,
  inquiry,
  selfEntry = false,
  canSend = true,
  t,
}: {
  id: string
  /** 录入订单: the person fills the form in themselves */
  selfEntry?: boolean
  /** Agencies may have sending to customers switched off */
  canSend?: boolean
  lang: string
  status: "ACTIVE" | "USED" | "EXPIRED" | "REVOKED"
  expiresAt: string
  defaultEmail: string
  emailOn: boolean
  inquiry: { id: string; reference: string } | null
  t: T
}) {
  const router = useRouter()
  const [share, setShare] = useState<{ url: string; qr: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [email, setEmail] = useState(defaultEmail)
  const [sending, startSend] = useTransition()
  const [revoking, startRevoke] = useTransition()
  const left = useMinutesLeft(expiresAt)
  const active = status === "ACTIVE" && left > 0

  useEffect(() => {
    if (!active) return
    shareLink(id).then((r) => {
      if (r.ok) setShare({ url: r.url, qr: r.qr })
      else
        setError(
          r.error === "no_site_url"
            ? t.errSiteUrl
            : r.error === "key"
              ? t.errKey
              : t.common.error
        )
    })
  }, [id, active, t])

  if (!active) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t.shareTitle}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          <p>
            {status === "USED"
              ? t.usedNote
              : status === "REVOKED"
                ? t.revokedNote
                : t.expiredNote}
          </p>
          {inquiry && (
            <Button asChild variant="outline" className="justify-self-start">
              <Link href={`/${lang}/inquiries/${inquiry.id}`}>
                {t.openInquiry} {inquiry.reference}
              </Link>
            </Button>
          )}
          {status !== "USED" && (
            <Button asChild className="justify-self-start">
              <Link href={`/${lang}/links/new`}>{t.new}</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    )
  }

  const hours = Math.floor(left / 60)
  const mins = left % 60

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.shareTitle}</CardTitle>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t.timeLeft
            .replace("{h}", String(hours))
            .replace("{m}", String(mins))}
        </p>
      </CardHeader>
      <CardContent className="grid gap-6">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {share && (selfEntry || !canSend) && (
          <div className="grid gap-2 rounded-lg border bg-muted/40 p-4">
            <p className="text-sm">{t.entryHint}</p>
            <Button asChild className="justify-self-start">
              <a href={share.url} target="_blank" rel="noopener">
                {t.openForm}
              </a>
            </Button>
          </div>
        )}
        {share && canSend && (
          <>
            <div className="grid gap-2">
              <Label htmlFor="link-url">{t.linkLabel}</Label>
              <div className="flex gap-2">
                <Input
                  id="link-url"
                  readOnly
                  value={share.url}
                  className="font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(share.url)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                    } catch {
                      toast.error(t.copyFailed)
                    }
                  }}
                >
                  {copied ? (
                    <Check className="me-2 size-4" aria-hidden />
                  ) : (
                    <Copy className="me-2 size-4" aria-hidden />
                  )}
                  {copied ? t.copied : t.copy}
                </Button>
              </div>
            </div>

            <figure className="grid justify-items-center gap-2">
              <div
                role="img"
                aria-label={t.qrLabel}
                className="size-56 rounded-xl bg-white p-3 [&>svg]:size-full"
                dangerouslySetInnerHTML={{ __html: share.qr }}
              />
              <figcaption className="text-center text-xs text-muted-foreground">
                {t.qrHint}
              </figcaption>
            </figure>

            {emailOn ? (
              <form
                className="grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  startSend(async () => {
                    const r = await emailLink({ id, email })
                    if (r.ok) {
                      toast.success(t.emailSent.replace("{to}", email))
                      router.refresh()
                    } else
                      toast.error(
                        r.error === "validation"
                          ? t.errEmail
                          : r.error === "auth"
                            ? t.errEmailAuth
                            : r.error === "rate_limited"
                              ? t.errEmailRate
                              : t.errEmailSend
                      )
                  })
                }}
              >
                <Label htmlFor="link-email">{t.emailTo}</Label>
                <div className="flex gap-2">
                  <Input
                    id="link-email"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Button type="submit" className="shrink-0" disabled={sending}>
                    <Mail className="me-2 size-4" aria-hidden />
                    {t.sendEmail}
                  </Button>
                </div>
              </form>
            ) : (
              <p className="text-xs text-muted-foreground">{t.emailOff}</p>
            )}
          </>
        )}

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              className="justify-self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={revoking}
            >
              {t.revoke}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t.revokeTitle}</AlertDialogTitle>
              <AlertDialogDescription>{t.revokeBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() =>
                  startRevoke(async () => {
                    const r = await revokeLink(id)
                    if (r.ok) router.refresh()
                    else toast.error(t.common.error)
                  })
                }
              >
                {t.revoke}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

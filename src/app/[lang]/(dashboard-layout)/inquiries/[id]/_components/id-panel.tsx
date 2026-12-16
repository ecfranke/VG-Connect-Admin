"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { deleteIdData, revealIdData } from "@/actions/inquiries"
import { toast } from "sonner"
import {
  CircleCheck,
  Eye,
  EyeOff,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react"

import type { IdData, IdMasked } from "@/lib/sensitive"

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

export type IdPanelText = {
  title: string
  domestic: string
  foreign: string
  idTypes: Record<string, string>
  idRegion: string
  provinces: Record<string, string>
  dobMatch: string
  dobMismatch: string
  dobFormat: string
  idNumber: string
  idExpiry: string
  card: string
  cardExpiry: string
  passport: string
  passportExpiry: string
  nationality: string
  visa: string
  visaExpiry: string
  show: string
  hide: string
  viewLogged: string
  delete: string
  deleteConfirm: string
  deleteBody: string
  cancel: string
  deleted: string
  purgedOn: string
  autoDelete: string
  noCvv: string
  keyError: string
  error: string
}

/**
 * Postpaid ID + credit card. Masked by default; "Show full numbers" fetches
 * them from the server on demand (logged), and they are never put in the page
 * until then. Hiding clears them from memory.
 */
export function IdPanel({
  inquiryId,
  masked,
  hasData,
  purgedAt,
  deleteOn,
  canReveal = true,
  canDelete = true,
  t,
}: {
  inquiryId: string
  masked: IdMasked | null
  hasData: boolean
  purgedAt: string | null
  deleteOn: string | null
  /** Agencies see the masked summary only */
  canReveal?: boolean
  canDelete?: boolean
  t: IdPanelText
}) {
  const router = useRouter()
  const [full, setFull] = useState<IdData | null>(null)
  const [pending, start] = useTransition()

  const reveal = () =>
    start(async () => {
      const r = await revealIdData(inquiryId)
      if (!r.ok) {
        toast.error(r.error === "key" ? t.keyError : t.error)
        return
      }
      setFull(r.data)
    })

  const remove = () =>
    start(async () => {
      const r = await deleteIdData(inquiryId)
      if (!r.ok) return void toast.error(t.error)
      setFull(null)
      toast.success(t.deleted)
      router.refresh()
    })

  const dots = (last4: string) => `•••• ${last4}`
  const rows: [string, string][] = []
  if (masked?.option === "DOMESTIC") {
    rows.push(
      [
        t.idTypes[masked.idType] ?? masked.idType,
        full?.option === "DOMESTIC" ? full.id.number : dots(masked.idLast4),
      ],
      [t.idExpiry, full?.option === "DOMESTIC" ? full.id.expiry : "••••"],
      [
        `${t.card} · ${masked.cardBrand}`,
        full?.option === "DOMESTIC"
          ? full.card.number.replace(/(\d{4})(?=\d)/g, "$1 ")
          : dots(masked.cardLast4),
      ],
      [t.cardExpiry, full?.option === "DOMESTIC" ? full.card.expiry : "••/••"]
    )
    // Issuing province last, so ID and card rows stay paired with their expiry
    if (masked.idRegion)
      rows.push([t.idRegion, t.provinces[masked.idRegion] ?? masked.idRegion])
  } else if (masked?.option === "FOREIGN") {
    rows.push(
      [t.nationality, masked.nationality],
      [
        t.passport,
        full?.option === "FOREIGN"
          ? full.passport.number
          : dots(masked.passportLast4),
      ],
      [
        t.passportExpiry,
        full?.option === "FOREIGN" ? full.passport.expiry : "••••",
      ],
      [
        t.visa,
        full?.option === "FOREIGN" ? full.visa.number : dots(masked.visaLast4),
      ],
      [t.visaExpiry, full?.option === "FOREIGN" ? full.visa.expiry : "••••"]
    )
  }

  return (
    <div className="grid gap-4">
      {masked && (
        <p className="text-sm text-muted-foreground">
          {masked.option === "DOMESTIC" ? t.domestic : t.foreign}
        </p>
      )}
      {masked?.option === "DOMESTIC" &&
        (masked.dobCheck === "mismatch" || masked.dobCheck === "format") && (
          <p
            role="note"
            className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {masked.dobCheck === "mismatch" ? t.dobMismatch : t.dobFormat}
          </p>
        )}
      {masked?.option === "DOMESTIC" && masked.dobCheck === "match" && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleCheck
            className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          {t.dobMatch}
        </p>
      )}
      {rows.length > 0 && (
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd
                className={
                  k === t.idRegion
                    ? "text-sm"
                    : "font-mono text-sm tabular-nums"
                }
              >
                {hasData || k === t.nationality || k === t.idRegion ? v : "—"}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {hasData
        ? canReveal && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {full ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFull(null)}
                  >
                    <EyeOff className="me-2 size-4" aria-hidden />
                    {t.hide}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={reveal}
                    disabled={pending}
                  >
                    <Eye className="me-2 size-4" aria-hidden />
                    {t.show}
                  </Button>
                )}
                {canDelete && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        disabled={pending}
                      >
                        <Trash2 className="me-2 size-4" aria-hidden />
                        {t.delete}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t.deleteBody}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-white hover:bg-destructive/90"
                          onClick={remove}
                        >
                          {t.delete}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  {t.viewLogged} {t.noCvv}
                  {deleteOn && <> {t.autoDelete.replace("{date}", deleteOn)}</>}
                </span>
              </p>
            </>
          )
        : purgedAt && (
            <p className="text-sm text-muted-foreground">
              {t.purgedOn.replace("{date}", purgedAt)}
            </p>
          )}
    </div>
  )
}

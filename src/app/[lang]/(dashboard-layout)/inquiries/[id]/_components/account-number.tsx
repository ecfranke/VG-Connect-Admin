"use client"

import { useState, useTransition } from "react"
import { revealPortAccount } from "@/actions/inquiries"
import { toast } from "sonner"
import { Eye, EyeOff } from "lucide-react"

import { Button } from "@/components/ui/button"

/** Masked carrier account number; "Show" fetches it on demand (logged). */
export function AccountNumber({
  inquiryId,
  last4,
  hasData,
  canReveal = true,
  t,
}: {
  inquiryId: string
  last4: string
  hasData: boolean
  canReveal?: boolean
  t: {
    show: string
    hide: string
    deleted: string
    keyError: string
    error: string
  }
}) {
  const [full, setFull] = useState<string | null>(null)
  const [pending, start] = useTransition()
  if (!hasData)
    return <span className="text-muted-foreground">{t.deleted}</span>
  if (!canReveal)
    return <span className="font-mono tabular-nums">•••• {last4}</span>
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="font-mono tabular-nums">{full ?? `•••• ${last4}`}</span>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2"
        disabled={pending}
        onClick={() =>
          full
            ? setFull(null)
            : start(async () => {
                const r = await revealPortAccount(inquiryId)
                if (!r.ok)
                  return void toast.error(
                    r.error === "key" ? t.keyError : t.error
                  )
                setFull(r.account)
              })
        }
      >
        {full ? (
          <EyeOff className="me-1.5 size-3.5" aria-hidden />
        ) : (
          <Eye className="me-1.5 size-3.5" aria-hidden />
        )}
        {full ? t.hide : t.show}
      </Button>
    </span>
  )
}

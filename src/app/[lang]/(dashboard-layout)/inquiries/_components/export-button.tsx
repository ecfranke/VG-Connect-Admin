"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Download, Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"

export type ExportText = {
  label: string
  count: string
  preparing: string
  forbidden: string
  failed: string
}

/**
 * 导出 CSV: fetches the file so the page can say what's happening — a
 * spinner while it's prepared, and a message if it can't be made (too many
 * rows, signed out, no network) instead of a silent "download failed".
 */
export function ExportButton({
  href,
  count,
  t,
  className,
}: {
  href: string
  count: number
  t: ExportText
  className?: string
}) {
  const [busy, setBusy] = useState(false)

  async function run() {
    if (busy || count === 0) return
    setBusy(true)
    try {
      const res = await fetch(href, { credentials: "same-origin" })
      const type = res.headers.get("content-type") ?? ""
      if (!res.ok || !type.includes("text/csv")) {
        // A sign-in page after an expired session also lands here
        const msg =
          res.status === 413
            ? await res.text()
            : res.status === 403 || res.redirected || res.ok
              ? t.forbidden
              : t.failed
        toast.error(msg, { duration: 8000 })
        return
      }
      const blob = await res.blob()
      const cd = res.headers.get("content-disposition") ?? ""
      const name =
        decodeURIComponent(/filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1] ?? "") ||
        "orders.csv"
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      toast.error(t.failed, { duration: 8000 })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy || count === 0}
      aria-busy={busy}
      onClick={run}
      className={cn(className)}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        <Download className="size-4" aria-hidden />
      )}
      {busy ? t.preparing : t.label}
      {!busy && (
        <span className="ms-0.5 tabular-nums text-muted-foreground">
          {t.count.replace("{n}", String(count))}
        </span>
      )}
    </Button>
  )
}

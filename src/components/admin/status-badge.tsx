import { cn } from "@/lib/utils"

// Colour is always paired with a text label, never used alone.
const tone: Record<string, string> = {
  // Publish status
  DRAFT: "bg-muted text-muted-foreground border-border",
  PUBLISHED:
    "bg-green-50 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900",
  ARCHIVED: "bg-muted text-muted-foreground border-border line-through",
  // Inquiry status
  NEW: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900",
  DISPATCHED:
    "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:border-violet-900",
  PROCESSING:
    "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  SUCCEEDED:
    "bg-green-50 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900",
  FAILED:
    "bg-red-50 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  RETURNED:
    "bg-orange-50 text-orange-900 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-900",
  CANCELLED: "bg-muted text-muted-foreground border-border",
  SPAM: "bg-muted text-muted-foreground border-border line-through",
  ACTIVE:
    "bg-green-50 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900",
  INACTIVE: "bg-muted text-muted-foreground border-border",
  // Customer links (ACTIVE above)
  USED: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900",
  EXPIRED: "bg-muted text-muted-foreground border-border",
  REVOKED: "bg-muted text-muted-foreground border-border line-through",
}

export function StatusBadge({
  status,
  label,
}: {
  status: string
  label: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone[status] ?? tone.DRAFT
      )}
    >
      <span
        aria-hidden
        className="size-1.5 rounded-full bg-current opacity-70"
      />
      {label}
    </span>
  )
}

export function CarrierDot({ color, name }: { color: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden
        className="size-2.5 rounded-full ring-1 ring-black/10 dark:ring-white/20"
        style={{ backgroundColor: color }}
      />
      {name}
    </span>
  )
}

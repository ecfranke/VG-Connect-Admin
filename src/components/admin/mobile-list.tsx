import Link from "next/link"
import { ChevronRight } from "lucide-react"

import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

export type MobileListItem = {
  id: string
  href: string
  title: ReactNode
  /** Right side of the first line — usually the status badge */
  trailing?: ReactNode
  /** Second line, small and muted: joined with " · " */
  meta?: ReactNode[]
  /** Third line, small and muted — e.g. when it came in */
  footnote?: ReactNode
  /** Small number shown before the title (sort order) */
  lead?: ReactNode
}

/**
 * Phone version of a data table: one tappable row per record, two lines,
 * no sideways scrolling. Shown below `md`; the table is hidden there.
 */
export function MobileList({
  items,
  className,
}: {
  items: MobileListItem[]
  className?: string
}) {
  return (
    <ul className={cn("divide-y md:hidden", className)}>
      {items.map((it) => (
        <li key={it.id}>
          <Link
            href={it.href}
            className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors active:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          >
            {it.lead != null && (
              <span className="w-6 shrink-0 text-end text-xs tabular-nums text-muted-foreground">
                {it.lead}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 truncate font-medium">{it.title}</div>
                {it.trailing && <div className="shrink-0">{it.trailing}</div>}
              </div>
              {it.meta && it.meta.length > 0 && (
                // The dot stays with the item before it, so a wrapped line
                // never starts with "·"
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                  {it.meta.map((m, i, all) => (
                    <span key={i} className="inline-flex items-center gap-1.5">
                      {m}
                      {i < all.length - 1 && <span aria-hidden>·</span>}
                    </span>
                  ))}
                </div>
              )}
              {it.footnote && (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {it.footnote}
                </div>
              )}
            </div>
            <ChevronRight
              className="size-4 shrink-0 text-muted-foreground/60 rtl:rotate-180"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}

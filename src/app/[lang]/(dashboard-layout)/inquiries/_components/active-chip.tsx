"use client"

import { useEffect } from "react"

/**
 * Phones: the status chips are one sideways-scrolling row, so the chosen one
 * (e.g. 「垃圾信息」 at the far end) is scrolled into view.
 */
export function ScrollActiveChip({ navId }: { navId: string }) {
  useEffect(() => {
    const nav = document.getElementById(navId)
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return
    const a = active.getBoundingClientRect()
    const n = nav.getBoundingClientRect()
    nav.scrollLeft += a.left - n.left - (n.width - a.width) / 2
  }, [navId])
  return null
}

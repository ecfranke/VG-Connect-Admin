"use client"

import dynamic from "next/dynamic"

/**
 * The chart library is about half of the dashboard's JavaScript: load it after
 * the page shows, with a same-size placeholder so nothing jumps.
 */
export const InquiriesChart = dynamic(
  () => import("./inquiries-chart").then((m) => m.InquiriesChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 w-full animate-pulse motion-reduce:animate-none rounded-md bg-muted" />
    ),
  }
)

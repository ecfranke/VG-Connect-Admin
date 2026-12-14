"use client"

import { useRouter } from "next/navigation"

/** Person filter for the activity log: navigates as soon as you pick someone. */
export function PersonFilter({
  label,
  allLabel,
  value,
  people,
  hrefFor,
}: {
  label: string
  allLabel: string
  value: string
  people: { id: string; name: string }[]
  /** URL for each choice ("" = everyone), built on the server */
  hrefFor: Record<string, string>
}) {
  const router = useRouter()
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => router.push(hrefFor[e.target.value] ?? hrefFor[""])}
        className="h-8 rounded-md border bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="">{allLabel}</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  )
}

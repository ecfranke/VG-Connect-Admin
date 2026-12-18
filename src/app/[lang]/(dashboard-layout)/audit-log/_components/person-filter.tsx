"use client"

import { useRouter } from "next/navigation"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/** The Select can't hold "", so "everyone" has its own value */
const ALL = "__all"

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
    <div className="flex items-center gap-2 text-sm">
      <span id="audit-person" className="text-muted-foreground">
        {label}
      </span>
      <Select
        value={value || ALL}
        onValueChange={(v) => {
          const id = v === ALL ? "" : v
          router.push(hrefFor[id] ?? hrefFor[""])
        }}
      >
        <SelectTrigger
          aria-labelledby="audit-person"
          className="h-8 w-auto min-w-36"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {people.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

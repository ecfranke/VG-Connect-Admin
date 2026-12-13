import Link from "next/link"
import { Plus, Star } from "lucide-react"

import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export type CatalogRow = {
  id: string
  href: string
  title: string
  subtitle?: string
  featured?: boolean
  cells: ReactNode[]
}

/** Shared list layout for mobile plans, internet plans and deals. */
export function CatalogList({
  newHref,
  newLabel,
  columns,
  rows,
  emptyText,
  featuredLabel,
  filters,
  search,
}: {
  newHref: string
  newLabel: string
  columns: string[]
  rows: CatalogRow[]
  emptyText: string
  featuredLabel: string
  filters?: { label: string; href: string; active: boolean }[]
  search?: {
    name: string
    value: string
    placeholder: string
    label: string
    hidden?: Record<string, string>
  }
}) {
  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {filters ? (
          <nav className="flex flex-wrap gap-1.5">
            {filters.map((f) => (
              <Link
                key={f.label}
                href={f.href}
                aria-current={f.active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  f.active
                    ? "border-foreground bg-foreground text-background"
                    : "bg-background hover:bg-accent"
                )}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {search && (
            <form role="search" className="flex gap-2">
              {Object.entries(search.hidden ?? {}).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <Input
                name={search.name}
                defaultValue={search.value}
                placeholder={search.placeholder}
                aria-label={search.label}
                className="w-full lg:w-60"
              />
            </form>
          )}
          <Button asChild>
            <Link href={newHref}>
              <Plus className="me-2 size-4" aria-hidden />
              {newLabel}
            </Link>
          </Button>
        </div>
      </div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((c, i) => (
                  <TableHead
                    key={c}
                    className={cn(
                      i === 0 && "ps-6",
                      i === columns.length - 1 && "pe-6"
                    )}
                  >
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="relative">
                  <TableCell className="ps-6">
                    <Link
                      href={r.href}
                      className="font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                    >
                      {r.title}
                    </Link>
                    {r.featured && (
                      <Star
                        className="ms-1.5 inline size-3.5 fill-amber-400 text-amber-500"
                        aria-label={featuredLabel}
                      />
                    )}
                    {r.subtitle && (
                      <div className="text-xs text-muted-foreground">
                        {r.subtitle}
                      </div>
                    )}
                  </TableCell>
                  {r.cells.map((cell, i) => (
                    <TableCell
                      key={i}
                      className={cn(i === r.cells.length - 1 && "pe-6")}
                    >
                      {cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  )
}

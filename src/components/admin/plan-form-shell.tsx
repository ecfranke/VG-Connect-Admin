"use client"

import Link from "next/link"
import { ChevronLeft } from "lucide-react"

import type { ReactNode } from "react"

import { Button, ButtonLoading } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

/** Two-column editor layout: sections on the left, sticky publish card on the right. */
export function PlanFormShell({
  backHref,
  backLabel,
  title,
  formId,
  saveLabel,
  pending,
  sections,
  sidebar,
  footer,
}: {
  backHref: string
  backLabel: string
  title: string
  formId: string
  saveLabel: string
  pending: boolean
  sections: { title: string; body: ReactNode }[]
  sidebar: ReactNode
  footer?: ReactNode
}) {
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Button
            variant="link"
            className="h-auto p-0 text-muted-foreground"
            asChild
          >
            <Link href={backHref}>
              <ChevronLeft className="me-1 size-4 rtl:rotate-180" aria-hidden />
              {backLabel}
            </Link>
          </Button>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        </div>
        <ButtonLoading
          form={formId}
          isLoading={pending}
          className="sm:min-w-32"
        >
          {saveLabel}
        </ButtonLoading>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="grid gap-4 lg:col-span-2">
          {sections.map((s) => (
            <Card key={s.title}>
              <CardHeader>
                <CardTitle className="text-base">{s.title}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">{s.body}</CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-4 lg:sticky lg:top-20">
          {sidebar}
          {footer}
        </div>
      </div>
    </>
  )
}

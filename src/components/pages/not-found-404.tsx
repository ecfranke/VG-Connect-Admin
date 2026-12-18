"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { FileQuestion } from "lucide-react"

import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"

const TEXT = {
  zh: {
    title: "找不到这个页面",
    body: "页面可能已被删除，或者链接有误。",
    home: "返回仪表盘",
  },
  en: {
    title: "Page not found",
    body: "It may have been deleted, or the link is wrong.",
    home: "Back to Dashboard",
  },
}

/**
 * Not found, in the admin's own style and language. `inLayout`: shown inside
 * the sidebar layout (a missing order, agency …); otherwise a full page.
 */
export function NotFound404({ inLayout = false }: { inLayout?: boolean }) {
  const params = useParams<{ lang?: string }>()
  const lang = params?.lang === "en" ? "en" : "zh"
  const t = TEXT[lang]
  return (
    <div
      className={cn(
        "flex w-full flex-col items-center justify-center gap-3 p-6 text-center",
        inLayout ? "min-h-[60vh]" : "min-h-screen bg-background"
      )}
    >
      <FileQuestion className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <p className="max-w-prose text-sm text-muted-foreground">{t.body}</p>
      <Button asChild className="mt-3">
        <Link href={`/${lang}`}>{t.home}</Link>
      </Button>
    </div>
  )
}

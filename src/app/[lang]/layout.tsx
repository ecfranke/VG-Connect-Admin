import { getServerSession } from "next-auth"

import { i18n } from "@/configs/i18n"
import { authOptions } from "@/configs/next-auth"
import { cn } from "@/lib/utils"

import "../globals.css"

import { Providers } from "@/providers"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"
import type { ReactNode } from "react"

import { Toaster as Sonner } from "@/components/ui/sonner"
import { Toaster } from "@/components/ui/toaster"

export const metadata: Metadata = {
  title: {
    template: "%s | VG Connect Admin",
    default: "VG Connect Admin",
  },
  robots: { index: false, follow: false },
  metadataBase: new URL(process.env.BASE_URL ?? "http://localhost:3001"),
}

export default async function RootLayout(props: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  const params = (await props.params) as { lang: LocaleType }
  const { children } = props

  const session = await getServerSession(authOptions)
  const direction = i18n.localeDirection[params.lang]

  return (
    <html
      lang={params.lang === "zh" ? "zh-CN" : "en"}
      dir={direction}
      suppressHydrationWarning
    >
      <body
        className={cn(
          "font-sans bg-background text-foreground antialiased overscroll-none"
        )}
      >
        <Providers locale={params.lang} direction={direction} session={session}>
          {children}
          <Toaster />
          <Sonner />
        </Providers>
      </body>
    </html>
  )
}

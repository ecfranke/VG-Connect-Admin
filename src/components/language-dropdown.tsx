"use client"

import { useCallback } from "react"
import Link from "next/link"
import { useParams, usePathname, useRouter } from "next/navigation"
import { Earth } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { LocaleType } from "@/types"

import { i18n } from "@/configs/i18n"
import { relocalizePathname } from "@/lib/i18n"
import { getDictionaryValue } from "@/lib/utils"

import { useSettings } from "@/hooks/use-settings"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function LanguageDropdown({
  dictionary,
}: {
  dictionary: DictionaryType
}) {
  const pathname = usePathname()
  const router = useRouter()
  const params = useParams()
  const { settings, updateSettings } = useSettings()

  const locale = params.lang as LocaleType
  const direction = i18n.localeDirection[locale]

  const setLocale = useCallback(
    (localeName: LocaleType) => {
      updateSettings({ ...settings, locale: localeName })
    },
    [settings, updateSettings]
  )

  return (
    <DropdownMenu dir={direction}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={dictionary.navigation.language.language}
          title={dictionary.navigation.language.language}
        >
          <Earth className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>
          {dictionary.navigation.language.language}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={locale}>
          {i18n.locales.map((locale) => {
            const localeName = i18n.localeNames[locale]
            const localizedLocaleName = getDictionaryValue(
              localeName,
              dictionary.navigation.language
            )

            return (
              <Link
                key={locale}
                href={relocalizePathname(pathname, locale)}
                onClick={(e) => {
                  setLocale(locale)
                  // Stay on the same page with the same filters (?status=…&page=…)
                  const extra = window.location.search + window.location.hash
                  if (extra && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault()
                    router.push(relocalizePathname(pathname, locale) + extra)
                  }
                }}
              >
                <DropdownMenuRadioItem value={locale}>
                  {localizedLocaleName}
                </DropdownMenuRadioItem>
              </Link>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

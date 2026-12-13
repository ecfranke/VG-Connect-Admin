"use client"

import Link from "next/link"
import { signOut, useSession } from "next-auth/react"
import { LogOut, UserRound } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { LocaleType } from "@/types"

import { getInitials } from "@/lib/utils"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function UserDropdown({
  dictionary,
  locale,
}: {
  dictionary: DictionaryType
  locale: LocaleType
}) {
  const { data } = useSession()
  const user = data?.user
  const initials = user?.name ? getInitials(user.name).slice(0, 2) : "?"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          aria-label={user?.name ?? "Account"}
        >
          <Avatar className="size-9">
            <AvatarFallback className="bg-transparent text-xs">
              {initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent forceMount align="end">
        <DropdownMenuLabel className="flex flex-col overflow-hidden">
          <span className="text-sm font-medium truncate">{user?.name}</span>
          <span className="text-xs text-muted-foreground truncate">
            {user?.email}
          </span>
          {user?.role && (
            <span className="text-xs text-muted-foreground">
              {dictionary.role[user.role]}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/${locale}/account`}>
            <UserRound className="me-2 size-4" />
            {dictionary.navigation.userNav.account}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => signOut({ callbackUrl: `/${locale}/sign-in` })}
        >
          <LogOut className="me-2 size-4" />
          {dictionary.navigation.userNav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

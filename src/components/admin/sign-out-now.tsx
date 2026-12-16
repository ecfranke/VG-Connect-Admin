"use client"

import { useEffect } from "react"
import { signOut } from "next-auth/react"

/** Ends a login that is no longer valid and returns to the sign-in page */
export function SignOutNow({ lang }: { lang: string }) {
  useEffect(() => {
    void signOut({ callbackUrl: `/${lang}/sign-in` })
  }, [lang])
  return null
}

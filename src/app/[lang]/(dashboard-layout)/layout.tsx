import type { LocaleType } from "@/types"
import type { ReactNode } from "react"

import { authenticateUser } from "@/lib/auth"
import { getDictionary } from "@/lib/get-dictionary"

import { SignOutNow } from "@/components/admin/sign-out-now"
import { Layout } from "@/components/layout"

export default async function DashboardLayout(props: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  const params = (await props.params) as { lang: LocaleType }

  const { children } = props

  const dictionary = await getDictionary(params.lang)
  // A login that's no longer valid (password reset, role changed, account or
  // agency disabled / deleted): sign out and back to the sign-in page
  const me = await authenticateUser().catch(() => null)
  if (!me) return <SignOutNow lang={params.lang} />

  return <Layout dictionary={dictionary}>{children}</Layout>
}

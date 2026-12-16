import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { getDictionary } from "@/lib/get-dictionary"
import { OWNER_ONLY, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { AddUserDialog } from "./_components/user-dialogs"
import { UserTable, userSelect } from "./_components/user-table"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"

export const metadata: Metadata = { title: "Accounts" }
export const dynamic = "force-dynamic"

/** Super admin: every account. Agency accounts are added on the agency's page. */
export default async function UsersPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(OWNER_ONLY)
  if (!me) return <Forbidden locale={lang} />

  const [users, carriers, agencies] = await Promise.all([
    db.user.findMany({
      where: { deletedAt: null },
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      select: userSelect,
    }),
    db.carrier.findMany({
      select: { id: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.agency.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ])
  const t = { ...d.users, common: d.common, roles: d.role }

  return (
    <PageBody>
      <PageHeader
        title={d.users.title}
        subtitle={d.users.subtitle}
        actions={<AddUserDialog t={t} carriers={carriers} />}
      />
      <UserTable
        users={users}
        me={me}
        d={d}
        lang={lang}
        carriers={carriers}
        agencies={agencies}
      />
    </PageBody>
  )
}

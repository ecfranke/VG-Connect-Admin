import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { CAN } from "@/lib/access"
import { getDictionary } from "@/lib/get-dictionary"
import { guard } from "@/lib/guard"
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
  const me = await guard(CAN.addStaff)
  if (!me) return <Forbidden locale={lang} />
  // Admins see and add 员工 accounts only; super admins manage everyone
  const owner = me.role === "OWNER"

  const [users, carriers, agencies] = await Promise.all([
    db.user.findMany({
      where: { deletedAt: null, ...(owner ? {} : { role: "STAFF" as const }) },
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
        subtitle={owner ? d.users.subtitle : d.users.subtitleAdmin}
        actions={
          owner ? (
            <AddUserDialog t={t} carriers={carriers} />
          ) : (
            <AddUserDialog t={t} roles={["STAFF"]} title={d.users.addStaff} />
          )
        }
      />
      <UserTable
        users={users}
        me={me}
        d={d}
        lang={lang}
        carriers={owner ? carriers : undefined}
        agencies={owner ? agencies : undefined}
        showCompany={owner}
      />
    </PageBody>
  )
}

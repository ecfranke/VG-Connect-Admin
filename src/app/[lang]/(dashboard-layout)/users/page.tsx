import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { dateTime } from "@/lib/format"
import { getDictionary } from "@/lib/get-dictionary"
import { OWNER_ONLY, guard } from "@/lib/guard"
import { db } from "@/lib/prisma"

import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AddUserDialog, UserRowActions } from "./_components/user-dialogs"
import { Forbidden } from "@/components/admin/forbidden"
import { PageBody, PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"

export const metadata: Metadata = { title: "Staff Accounts" }
export const dynamic = "force-dynamic"

export default async function UsersPage(props: {
  params: Promise<{ lang: string }>
}) {
  const lang = (await props.params).lang as LocaleType
  const d = await getDictionary(lang)
  const me = await guard(OWNER_ONLY)
  if (!me) return <Forbidden locale={lang} />

  const users = await db.user.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      lastLoginAt: true,
      lockedUntil: true,
      totpEnabledAt: true,
      _count: { select: { passkeys: true } },
    },
  })
  const t = { ...d.users, common: d.common, roles: d.role }

  return (
    <PageBody>
      <PageHeader
        title={d.users.title}
        subtitle={d.users.subtitle}
        actions={<AddUserDialog t={t} />}
      />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="ps-6">{d.users.name}</TableHead>
              <TableHead>{d.users.role}</TableHead>
              <TableHead className="max-md:hidden">
                {d.users.twoFactor}
              </TableHead>
              <TableHead className="max-md:hidden">
                {d.users.lastLogin}
              </TableHead>
              <TableHead>{d.common.status}</TableHead>
              <TableHead className="pe-6 text-end">
                <span className="sr-only">{d.common.actions}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="ps-6">
                  <div className="font-medium">
                    {u.name}
                    {u.id === me.id && (
                      <span className="ms-2 text-xs text-muted-foreground">
                        ({d.users.you})
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{u.email}</div>
                  <div className="text-xs text-muted-foreground md:hidden">
                    {d.users.twoFactor}:{" "}
                    {u.totpEnabledAt || u._count.passkeys
                      ? d.users.twoFactorOn
                      : d.users.twoFactorOff}
                    {" · "}
                    {u.lastLoginAt
                      ? dateTime(u.lastLoginAt, lang)
                      : d.users.never}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {d.role[u.role]}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap max-md:hidden">
                  {u.totpEnabledAt || u._count.passkeys ? (
                    <span>
                      {d.users.twoFactorOn}
                      <span className="text-muted-foreground">
                        {" · "}
                        {[
                          u.totpEnabledAt ? "TOTP" : null,
                          u._count.passkeys
                            ? `Passkey ×${u._count.passkeys}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" + ")}
                      </span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {d.users.twoFactorOff}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap max-md:hidden">
                  {u.lastLoginAt
                    ? dateTime(u.lastLoginAt, lang)
                    : d.users.never}
                </TableCell>
                <TableCell>
                  <StatusBadge
                    status={u.active ? "ACTIVE" : "INACTIVE"}
                    label={u.active ? d.common.active : d.common.inactive}
                  />
                </TableCell>
                <TableCell className="pe-6 text-end">
                  {u.id !== me.id && (
                    <UserRowActions
                      t={t}
                      user={{
                        id: u.id,
                        name: u.name,
                        active: u.active,
                        has2fa: Boolean(u.totpEnabledAt || u._count.passkeys),
                      }}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </PageBody>
  )
}

import type { DictionaryType } from "@/lib/get-dictionary"
import type { LocaleType } from "@/types"
import type { Role } from "@prisma/client"

import { managesUser } from "@/lib/access"
import { dateTime } from "@/lib/format"

import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { StatusBadge } from "@/components/admin/status-badge"
import { UserRowActions } from "./user-dialogs"

export type UserRow = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  agencyId: string | null
  lastLoginAt: Date | null
  totpEnabledAt: Date | null
  agency: { name: string } | null
  carriers: { id: string; name: string }[]
  _count: { passkeys: number }
}

export const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  agencyId: true,
  lastLoginAt: true,
  totpEnabledAt: true,
  agency: { select: { name: true } },
  carriers: {
    select: { id: true, name: true },
    orderBy: { sortOrder: "asc" as const },
  },
  _count: { select: { passkeys: true } },
}

/** Accounts list; actions only on rows this person may manage */
export function UserTable({
  users,
  me,
  d,
  lang,
  carriers,
  agencies,
  showCompany = true,
}: {
  users: UserRow[]
  me: { id: string; role: Role; agencyId: string | null }
  d: DictionaryType
  lang: LocaleType
  carriers?: { id: string; name: string }[]
  /** Super admin pages: enables changing roles and deleting */
  agencies?: { id: string; name: string }[]
  showCompany?: boolean
}) {
  const t = { ...d.users, common: d.common, roles: d.role }
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="ps-6 whitespace-nowrap">
              {d.users.name}
            </TableHead>
            <TableHead>{d.users.role}</TableHead>
            {showCompany && (
              <TableHead className="whitespace-nowrap max-md:hidden">
                {d.users.company}
              </TableHead>
            )}
            <TableHead className="whitespace-nowrap max-md:hidden">
              {d.users.twoFactor}
            </TableHead>
            <TableHead className="whitespace-nowrap max-md:hidden">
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
                <div className="font-medium whitespace-nowrap">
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
              {showCompany && (
                <TableCell className="text-xs whitespace-nowrap max-md:hidden">
                  {u.agency?.name ??
                    (u.role === "PROCESSOR"
                      ? u.carriers.map((c) => c.name).join(", ") || "—"
                      : "—")}
                </TableCell>
              )}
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
                {u.lastLoginAt ? dateTime(u.lastLoginAt, lang) : d.users.never}
              </TableCell>
              <TableCell>
                <StatusBadge
                  status={u.active ? "ACTIVE" : "INACTIVE"}
                  label={u.active ? d.common.active : d.common.inactive}
                />
              </TableCell>
              <TableCell className="w-12 pe-4 text-end">
                {u.id !== me.id && managesUser(me, u) && (
                  <UserRowActions
                    t={t}
                    carriers={carriers}
                    admin={
                      me.role === "OWNER" && agencies && carriers
                        ? {
                            role: u.role,
                            agencyId: u.agencyId,
                            brandIds: u.carriers.map((c) => c.id),
                            agencies,
                            carriers,
                          }
                        : undefined
                    }
                    user={{
                      id: u.id,
                      name: u.name,
                      active: u.active,
                      has2fa: Boolean(u.totpEnabledAt || u._count.passkeys),
                      brandIds:
                        u.role === "PROCESSOR" && me.role === "OWNER"
                          ? u.carriers.map((c) => c.id)
                          : undefined,
                    }}
                  />
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

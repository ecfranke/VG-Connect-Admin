import "server-only"

import { getServerSession } from "next-auth"

import type { Role } from "@prisma/client"

import { authOptions } from "@/configs/next-auth"
import { db } from "@/lib/prisma"

export async function getSession() {
  return await getServerSession(authOptions)
}

/**
 * Use at the top of every server action / server page that reads or writes data.
 * Re-checks the database so a deactivated user loses access immediately,
 * even if their session cookie hasn't expired yet.
 */
export async function authenticateUser(allowedRoles?: Role[]) {
  const session = await getSession()
  if (!session?.user?.id) throw new Error("Unauthorized")

  const row = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      agencyId: true,
      agency: true,
      carriers: { select: { id: true } },
      sessionVersion: true,
      deletedAt: true,
    },
  })
  // A disabled agency locks out all of its accounts right away; a password
  // reset / role change / deactivation ends logins made before it
  if (
    !row ||
    !row.active ||
    row.deletedAt ||
    (row.agency && !row.agency.active) ||
    (session.user.sv ?? 0) !== row.sessionVersion
  )
    throw new Error("Unauthorized")
  if (allowedRoles && !allowedRoles.includes(row.role)) {
    throw new Error("Forbidden")
  }
  const { carriers, sessionVersion: _sv, deletedAt: _d, ...user } = row
  /** Processors: the carrier brands they handle */
  return { ...user, carrierIds: carriers.map((c) => c.id) }
}

export type Actor = Awaited<ReturnType<typeof authenticateUser>>

export async function audit(
  userId: string | null,
  action: string,
  entity: string,
  entityId?: string,
  detail?: Record<string, unknown>
) {
  await db.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId,
      detail: detail ? JSON.parse(JSON.stringify(detail)) : undefined,
    },
  })
}

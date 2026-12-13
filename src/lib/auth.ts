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

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, active: true },
  })
  if (!user || !user.active) throw new Error("Unauthorized")
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new Error("Forbidden")
  }
  return user
}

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

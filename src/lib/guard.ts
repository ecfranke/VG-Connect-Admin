import "server-only"

import type { Role } from "@prisma/client"

import { CAN } from "@/lib/access"
import { authenticateUser } from "@/lib/auth"

/** For server pages: returns the user, or null if they lack the role. */
export async function guard(roles?: Role[]) {
  try {
    return await authenticateUser(roles)
  } catch {
    return null
  }
}

/** Carriers, plans, deals, stores */
export const EDITOR_ROLES: Role[] = CAN.editCatalog
export const OWNER_ONLY: Role[] = ["OWNER"]

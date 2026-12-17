import type { Actor } from "@/lib/auth"
import type { Agency, Prisma, Role } from "@prisma/client"

import { db } from "@/lib/prisma"

/**
 * Who may do what. One place, so pages, actions and the navigation agree.
 *
 * 超级管理员 OWNER · 管理员 ADMIN · 员工 STAFF ·
 * 代理公司管理员 AGENCY_ADMIN · 代理负责人 AGENCY_MEMBER · 订单处理员 PROCESSOR
 */
export const ROLES: Role[] = [
  "OWNER",
  "STAFF",
  "ADMIN",
  "AGENCY_ADMIN",
  "AGENCY_MEMBER",
  "PROCESSOR",
]

export const INTERNAL: Role[] = ["OWNER", "ADMIN", "STAFF"]
export const AGENCY: Role[] = ["AGENCY_ADMIN", "AGENCY_MEMBER"]

export const CAN = {
  /** Every order, no matter who brought it */
  seeAllOrders: INTERNAL,
  /** Create customer links / enter orders */
  placeOrders: ["OWNER", "STAFF", "AGENCY_ADMIN", "AGENCY_MEMBER"],
  /** Review and send to a carrier; recall; handle returned orders */
  dispatch: ["OWNER", "ADMIN", "STAFF"],
  /** Start, record the result, return for corrections */
  process: ["OWNER", "PROCESSOR"],
  /** Cancel / mark spam / reopen, assign, internal notes */
  manageOrders: ["OWNER", "STAFF", "ADMIN"],
  /** ID, card and account numbers (each look is logged) */
  revealSensitive: ["OWNER", "STAFF", "ADMIN", "PROCESSOR"],
  deleteOrders: ["OWNER"],
  /** Remove customer links for good (the orders they produced stay) */
  deleteLinks: ["OWNER"],
  /** Download the order list as CSV (agency admins: their company only) */
  exportOrders: ["OWNER", "AGENCY_ADMIN"],
  editCatalog: ["OWNER", "ADMIN", "STAFF"],
  /** Create an agency together with its first agency admin */
  createAgencies: ["OWNER", "ADMIN"],
  /** Rename / disable an agency, add accounts to it */
  manageAgencies: ["OWNER"],
  /** Carriers it may sell, links, result numbers, our mailbox */
  editAgencyPermissions: ["OWNER", "ADMIN", "STAFF"],
  /** Own company's members and mailbox */
  manageOwnAgency: ["AGENCY_ADMIN"],
  manageUsers: ["OWNER"],
  /** Add 员工 accounts (admins: staff only; super admins: anyone) */
  addStaff: ["OWNER", "ADMIN"],
  siteSettings: ["OWNER"],
  auditLog: ["OWNER"],
} satisfies Record<string, Role[]>

export type Ability = keyof typeof CAN

export function can(role: Role, ability: Ability) {
  return (CAN[ability] as Role[]).includes(role)
}

export const isAgency = (role: Role) => AGENCY.includes(role)

/** Statuses a processor works with (dispatched to their brands) */
export const PROCESSOR_STATUSES = [
  "DISPATCHED",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
] as const

/** Which orders this person may see */
export function orderScope(
  a: Pick<Actor, "role" | "agencyId" | "carrierIds">
): Prisma.InquiryWhereInput {
  if (can(a.role, "seeAllOrders")) return {}
  if (isAgency(a.role)) return { agencyId: a.agencyId ?? "__none__" }
  if (a.role === "PROCESSOR")
    return {
      dispatchCarrierId: { in: a.carrierIds },
      status: { in: [...PROCESSOR_STATUSES] },
    }
  return { id: "__none__" }
}

/** Which customer links this person may see */
export function linkScope(
  a: Pick<Actor, "role" | "agencyId">
): Prisma.InquiryLinkWhereInput {
  if (can(a.role, "seeAllOrders")) return {}
  if (isAgency(a.role)) return { agencyId: a.agencyId ?? "__none__" }
  return { id: "__none__" }
}

/** Closed statuses start the 30-day clock for deleting ID & card numbers */
export const CLOSED_STATUSES = [
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "SPAM",
] as const

/**
 * Super admins manage every account. An agency admin manages the reps of
 * their own agency (代理公司管理员给本公司代理负责人开账号).
 */
export function managesUser(
  me: Pick<Actor, "role" | "agencyId">,
  target: { role: Role; agencyId: string | null }
) {
  if (me.role === "OWNER") return true
  return (
    me.role === "AGENCY_ADMIN" &&
    target.role === "AGENCY_MEMBER" &&
    !!me.agencyId &&
    target.agencyId === me.agencyId
  )
}

/** May this agency sell this carrier's plans? */
export async function agencySells(
  agency: Pick<Agency, "id" | "allCarriers">,
  carrierId: string
) {
  if (agency.allCarriers) return true
  const hit = await db.agency.count({
    where: { id: agency.id, carriers: { some: { id: carrierId } } },
  })
  return hit > 0
}

/** Carrier IDs an agency may sell (null = all) */
export async function agencyCarrierIds(
  agency: Pick<Agency, "id" | "allCarriers">
) {
  if (agency.allCarriers) return null
  const rows = await db.agency.findUnique({
    where: { id: agency.id },
    select: { carriers: { select: { id: true } } },
  })
  return rows?.carriers.map((c) => c.id) ?? []
}

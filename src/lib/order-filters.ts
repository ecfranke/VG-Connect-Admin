import "server-only"

import type { Actor } from "@/lib/auth"
import type { InquiryStatus, Prisma } from "@prisma/client"

import { PROCESSOR_STATUSES, can, isAgency, orderScope } from "@/lib/access"

export const ALL_STATUSES: InquiryStatus[] = [
  "NEW",
  "DISPATCHED",
  "PROCESSING",
  "RETURNED",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "SPAM",
]

/** The order list's URL filters (also what the CSV export takes) */
export type OrderParams = {
  status?: string
  q?: string
  page?: string
  /** Agency id, or "direct" for our own orders (internal only) */
  agency?: string
  /** Who placed it: a user id (internal, or an agency admin for their people) */
  placedBy?: string
  /** Who it's assigned to: a user id, or "none" (internal only) */
  assignee?: string
  /** Submitted from / to, YYYY-MM-DD in Toronto time, both days included */
  from?: string
  to?: string
}

/** Which of the extra filters this person gets */
export function filterAccess(me: Pick<Actor, "role">) {
  const internal = can(me.role, "seeAllOrders")
  return {
    agency: internal,
    placedBy: internal || me.role === "AGENCY_ADMIN",
    assignee: internal,
    dates: internal || isAgency(me.role),
  }
}

/** Status chips each role works with */
export function statusesFor(me: Pick<Actor, "role">): InquiryStatus[] {
  if (me.role === "PROCESSOR") return [...PROCESSOR_STATUSES]
  return can(me.role, "seeAllOrders")
    ? ALL_STATUSES
    : ALL_STATUSES.filter((s) => s !== "SPAM")
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Midnight in Toronto at the start of a YYYY-MM-DD day, as an instant */
function torontoMidnight(ymd: string) {
  // Midnight EST is 05:00Z; read the offset there (midnight is never inside
  // a daylight-saving change, which happens at 2 a.m.)
  const guess = new Date(`${ymd}T05:00:00Z`)
  const offset =
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Toronto",
      timeZoneName: "longOffset",
    })
      .formatToParts(guess)
      .find((p) => p.type === "timeZoneName")
      ?.value.replace("GMT", "") || "-05:00"
  return new Date(`${ymd}T00:00:00${offset}`)
}

/** The day after a YYYY-MM-DD day */
function nextDay(ymd: string) {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/**
 * Turns the URL filters into a query: always inside what this person may
 * see (orderScope), and ignoring any filter their role doesn't get.
 */
export function orderFilters(me: Actor, sp: OrderParams) {
  const access = filterAccess(me)
  const statuses = statusesFor(me)
  const internal = can(me.role, "seeAllOrders")

  const status = statuses.includes(sp.status as InquiryStatus)
    ? (sp.status as InquiryStatus)
    : undefined
  const q = (sp.q ?? "").trim().slice(0, 100)
  const id = (v?: string) => (v && /^[\w-]{1,64}$/.test(v) ? v : undefined)
  const agency = access.agency ? id(sp.agency) : undefined
  const placedBy = access.placedBy ? id(sp.placedBy) : undefined
  const assignee = access.assignee ? id(sp.assignee) : undefined
  let from = access.dates && DAY.test(sp.from ?? "") ? sp.from : undefined
  let to = access.dates && DAY.test(sp.to ?? "") ? sp.to : undefined
  if (from && to && from > to) [from, to] = [to, from]

  // Everything except the status; the status chips count within this
  const and: Prisma.InquiryWhereInput[] = [orderScope(me)]
  if (q)
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { companyName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q.replace(/\D/g, "") || q } },
        { reference: { contains: q.toUpperCase() } },
      ],
    })
  if (agency) and.push({ agencyId: agency === "direct" ? null : agency })
  if (placedBy) and.push({ placedById: placedBy })
  if (assignee)
    and.push({ assignedToId: assignee === "none" ? null : assignee })
  if (from || to)
    and.push({
      createdAt: {
        ...(from ? { gte: torontoMidnight(from) } : {}),
        ...(to ? { lt: torontoMidnight(nextDay(to)) } : {}),
      },
    })

  const statusWhere: Prisma.InquiryWhereInput = status
    ? { status }
    : internal
      ? { status: { not: "SPAM" } }
      : {}

  return {
    where: { AND: [...and, statusWhere] } as Prisma.InquiryWhereInput,
    /** Same filters without the status, for the counts on the status chips */
    baseWhere: { AND: and } as Prisma.InquiryWhereInput,
    /** Any filter or search besides the status */
    narrowed: Boolean(q || agency || placedBy || assignee || from || to),
    status,
    q,
    agency,
    placedBy,
    assignee,
    from,
    to,
    /** The filters as URL params (no page), for links and the export */
    params: Object.fromEntries(
      Object.entries({
        status,
        q: q || undefined,
        agency,
        placedBy,
        assignee,
        from,
        to,
      }).filter(([, v]) => v)
    ) as Record<string, string>,
  }
}

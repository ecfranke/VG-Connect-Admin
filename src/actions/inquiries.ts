"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import type { Actor } from "@/lib/auth"
import type { IdData } from "@/lib/sensitive"
import type { InquiryStatus } from "@prisma/client"
import type { ActionResult } from "./catalog"

import { CAN, INTERNAL, orderScope } from "@/lib/access"
import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"
import { openAccount, openIdData } from "@/lib/sensitive"

/** The order, if this person may see it (null otherwise) */
async function orderFor(me: Actor, id: string) {
  return db.inquiry.findFirst({ where: { AND: [{ id }, orderScope(me)] } })
}

async function event(
  inquiryId: string,
  type: string,
  actorId: string,
  detail?: string | null
) {
  await db.inquiryEvent.create({
    data: { inquiryId, type, actorId, detail: detail || null },
  })
}

const done = () => {
  revalidatePath("/", "layout")
  return { ok: true } as const
}

/* ── Dispatch (管理公司员工) ─────────────────────────────────────────────── */

const DispatchSchema = z.object({
  id: z.string().uuid(),
  carrierId: z.string().uuid(),
})

/** Send a New (or Returned) order to a carrier's processors */
export async function dispatchOrder(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.dispatch).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = DispatchSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const carrier = await db.carrier.findUnique({
    where: { id: parsed.data.carrierId },
  })
  if (!carrier) return { ok: false, error: "validation" }

  const r = await db.inquiry.updateMany({
    where: { id: parsed.data.id, status: { in: ["NEW", "RETURNED"] } },
    data: {
      status: "DISPATCHED",
      dispatchCarrierId: carrier.id,
      dispatchedAt: new Date(),
      processorId: null,
      returnReason: null,
      closedAt: null,
    },
  })
  if (r.count !== 1) return { ok: false, error: "stale" }
  await event(parsed.data.id, "DISPATCHED", me.id, carrier.name)
  await audit(me.id, "dispatch", "Inquiry", parsed.data.id, {
    carrier: carrier.name,
  })
  return done()
}

const IdOnly = z.object({ id: z.string().uuid() })

/** Take a dispatched order back before a processor has started on it */
export async function recallOrder(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.dispatch).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = IdOnly.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const r = await db.inquiry.updateMany({
    where: { id: parsed.data.id, status: "DISPATCHED" },
    data: { status: "NEW", dispatchedAt: null },
  })
  if (r.count !== 1) return { ok: false, error: "stale" }
  await event(parsed.data.id, "RECALLED", me.id)
  await audit(me.id, "recall", "Inquiry", parsed.data.id)
  return done()
}

/* ── Processing (订单处理员) ──────────────────────────────────────────────── */

export async function startProcessing(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.process).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = IdOnly.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  if (!(await orderFor(me, parsed.data.id)))
    return { ok: false, error: "forbidden" }
  const r = await db.inquiry.updateMany({
    where: { id: parsed.data.id, status: "DISPATCHED" },
    data: { status: "PROCESSING", processorId: me.id },
  })
  if (r.count !== 1) return { ok: false, error: "stale" }
  await event(parsed.data.id, "PROCESSING", me.id)
  await audit(me.id, "process", "Inquiry", parsed.data.id)
  return done()
}

const ResultSchema = z
  .object({
    id: z.string().uuid(),
    outcome: z.enum(["SUCCEEDED", "FAILED"]),
    phone: z.string().trim().max(40).optional().default(""),
    account: z.string().trim().max(80).optional().default(""),
    note: z.string().trim().max(2000).optional().default(""),
  })
  // A failure needs a reason
  .refine((v) => v.outcome === "SUCCEEDED" || v.note.length > 0, {
    path: ["note"],
  })

/** 回单: the processor reports what happened */
export async function recordResult(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.process).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = ResultSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const v = parsed.data
  if (!(await orderFor(me, v.id))) return { ok: false, error: "forbidden" }
  const current = await db.inquiry.findUnique({
    where: { id: v.id },
    select: { processorId: true },
  })
  const r = await db.inquiry.updateMany({
    where: { id: v.id, status: { in: ["DISPATCHED", "PROCESSING"] } },
    data: {
      status: v.outcome,
      processorId: current?.processorId ?? me.id,
      resultPhone: v.phone || null,
      resultAccount: v.account || null,
      resultNote: v.note || null,
      resultAt: new Date(),
      closedAt: new Date(),
    },
  })
  if (r.count !== 1) return { ok: false, error: "stale" }
  await event(v.id, v.outcome, me.id, v.note)
  await audit(me.id, "result", "Inquiry", v.id, { outcome: v.outcome })
  return done()
}

const ReturnSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().min(1).max(2000),
})

/** Send it back to whoever placed it, to fill in corrected details */
export async function returnOrder(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.process).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = ReturnSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  if (!(await orderFor(me, parsed.data.id)))
    return { ok: false, error: "forbidden" }
  const r = await db.inquiry.updateMany({
    where: {
      id: parsed.data.id,
      status: { in: ["DISPATCHED", "PROCESSING"] },
    },
    data: { status: "RETURNED", returnReason: parsed.data.reason },
  })
  if (r.count !== 1) return { ok: false, error: "stale" }
  await event(parsed.data.id, "RETURNED", me.id, parsed.data.reason)
  await audit(me.id, "return", "Inquiry", parsed.data.id)
  return done()
}

/* ── Our side: cancel, spam, reopen ─────────────────────────────────────── */

const StatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["CANCELLED", "SPAM", "NEW"]),
})

/**
 * Cancel or mark spam (only before dispatch); reopen a closed order.
 * Reopening a Succeeded / Failed order is for the super admin only.
 */
export async function updateInquiryStatus(
  input: unknown
): Promise<ActionResult> {
  const me = await authenticateUser(CAN.manageOrders).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = StatusSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  const { id, status } = parsed.data
  const from: InquiryStatus[] =
    status === "NEW"
      ? me.role === "OWNER"
        ? ["CANCELLED", "SPAM", "SUCCEEDED", "FAILED"]
        : ["CANCELLED", "SPAM"]
      : ["NEW", "RETURNED"]
  const r = await db.inquiry.updateMany({
    where: { id, status: { in: from } },
    data: {
      status,
      // Closed statuses start the clock for deleting ID & card numbers
      closedAt: status === "NEW" ? null : new Date(),
      ...(status === "NEW"
        ? { dispatchedAt: null, processorId: null, resultAt: null }
        : {}),
    },
  })
  if (r.count !== 1) return { ok: false, error: "stale" }
  await event(id, status === "NEW" ? "REOPENED" : status, me.id)
  await audit(me.id, "status", "Inquiry", id, { status })
  return done()
}

const AssignSchema = z.object({
  id: z.string().uuid(),
  assignedToId: z
    .union([z.literal("none"), z.string().uuid()])
    .transform((v) => (v === "none" ? null : v)),
})

export async function assignInquiry(input: unknown): Promise<ActionResult> {
  const user = await authenticateUser(CAN.manageOrders).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = AssignSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  // Only our own people look after an order
  if (
    parsed.data.assignedToId &&
    !(await db.user.findFirst({
      where: {
        id: parsed.data.assignedToId,
        role: { in: INTERNAL },
        active: true,
        deletedAt: null,
      },
      select: { id: true },
    }))
  )
    return { ok: false, error: "validation" }

  await db.inquiry.update({
    where: { id: parsed.data.id },
    data: { assignedToId: parsed.data.assignedToId },
  })
  await audit(user.id, "assign", "Inquiry", parsed.data.id, {
    assignedToId: parsed.data.assignedToId,
  })
  return done()
}

const NoteSchema = z.object({
  inquiryId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
})

/** Internal notes: only our own people see them */
export async function addInquiryNote(input: unknown): Promise<ActionResult> {
  const user = await authenticateUser(CAN.manageOrders).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = NoteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  const note = await db.inquiryNote.create({
    data: { ...parsed.data, authorId: user.id },
  })
  await audit(user.id, "note", "Inquiry", parsed.data.inquiryId)
  revalidatePath("/", "layout")
  return { ok: true, id: note.id }
}

/* ── ID & card numbers ──────────────────────────────────────────────────── */

const IdSchema = z.string().uuid()

/** Our staff and the carrier's processor may see the full numbers; every look is logged. */
export async function revealIdData(
  inquiryId: unknown
): Promise<{ ok: true; data: IdData } | { ok: false; error: string }> {
  const user = await authenticateUser(CAN.revealSensitive).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const id = IdSchema.safeParse(inquiryId)
  if (!id.success) return { ok: false, error: "validation" }
  if (!(await orderFor(user, id.data))) return { ok: false, error: "forbidden" }

  const q = await db.inquiry.findUnique({
    where: { id: id.data },
    select: { idDataEnc: true },
  })
  if (!q?.idDataEnc) return { ok: false, error: "gone" }
  let data: IdData
  try {
    data = openIdData(q.idDataEnc)
  } catch {
    return { ok: false, error: "key" }
  }
  await audit(user.id, "view_sensitive", "Inquiry", id.data)
  return { ok: true, data }
}

export async function deleteIdData(inquiryId: unknown): Promise<ActionResult> {
  const user = await authenticateUser(CAN.manageOrders).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const id = IdSchema.safeParse(inquiryId)
  if (!id.success) return { ok: false, error: "validation" }

  await db.inquiry.update({
    where: { id: id.data },
    data: { idDataEnc: null, portAccountEnc: null, idPurgedAt: new Date() },
  })
  await audit(user.id, "delete_sensitive", "Inquiry", id.data)
  revalidatePath("/", "layout")
  return { ok: true }
}

/** Port-in: the customer's account number at their current carrier (logged) */
export async function revealPortAccount(
  inquiryId: unknown
): Promise<{ ok: true; account: string } | { ok: false; error: string }> {
  const user = await authenticateUser(CAN.revealSensitive).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const id = IdSchema.safeParse(inquiryId)
  if (!id.success) return { ok: false, error: "validation" }
  if (!(await orderFor(user, id.data))) return { ok: false, error: "forbidden" }
  const q = await db.inquiry.findUnique({
    where: { id: id.data },
    select: { portAccountEnc: true },
  })
  if (!q?.portAccountEnc) return { ok: false, error: "gone" }
  let account: string
  try {
    account = openAccount(q.portAccountEnc)
  } catch {
    return { ok: false, error: "key" }
  }
  await audit(user.id, "view_sensitive", "Inquiry", id.data, {
    what: "port_account",
  })
  return { ok: true, account }
}

const DeleteSchema = z.array(z.string().uuid()).min(1).max(100)

/** Owner only: permanently delete inquiries (notes and ID data go with them) */
export async function deleteInquiries(
  ids: unknown
): Promise<ActionResult & { count?: number }> {
  const user = await authenticateUser(CAN.deleteOrders).catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = DeleteSchema.safeParse(ids)
  if (!parsed.success) return { ok: false, error: "validation" }

  const found = await db.inquiry.findMany({
    where: { id: { in: parsed.data } },
    select: { id: true, reference: true, name: true },
  })
  if (found.length === 0) return { ok: false, error: "gone" }
  await db.$transaction([
    db.inquiry.deleteMany({ where: { id: { in: found.map((f) => f.id) } } }),
    db.auditLog.createMany({
      data: found.map((f) => ({
        userId: user.id,
        action: "delete",
        entity: "Inquiry",
        entityId: f.id,
        detail: { name: `${f.name} · ${f.reference}` },
      })),
    }),
  ])
  revalidatePath("/", "layout")
  return { ok: true, count: found.length }
}

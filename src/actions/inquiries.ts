"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import type { IdData } from "@/lib/sensitive"
import type { ActionResult } from "./catalog"

import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"
import { openAccount, openIdData } from "@/lib/sensitive"

// Every signed-in role (including STAFF) can work inquiries.

const StatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST", "SPAM"]),
})

export async function updateInquiryStatus(
  input: unknown
): Promise<ActionResult> {
  const user = await authenticateUser().catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = StatusSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  // Won / Lost / Spam start the clock for deleting ID & card numbers;
  // reopening an inquiry stops it.
  const closing = ["WON", "LOST", "SPAM"].includes(parsed.data.status)
  const current = await db.inquiry.findUnique({
    where: { id: parsed.data.id },
    select: { closedAt: true },
  })
  await db.inquiry.update({
    where: { id: parsed.data.id },
    data: {
      status: parsed.data.status,
      closedAt: closing ? (current?.closedAt ?? new Date()) : null,
    },
  })
  await audit(user.id, "status", "Inquiry", parsed.data.id, {
    status: parsed.data.status,
  })
  revalidatePath("/", "layout")
  return { ok: true }
}

const AssignSchema = z.object({
  id: z.string().uuid(),
  assignedToId: z
    .union([z.literal("none"), z.string().uuid()])
    .transform((v) => (v === "none" ? null : v)),
})

export async function assignInquiry(input: unknown): Promise<ActionResult> {
  const user = await authenticateUser().catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = AssignSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  await db.inquiry.update({
    where: { id: parsed.data.id },
    data: { assignedToId: parsed.data.assignedToId },
  })
  await audit(user.id, "assign", "Inquiry", parsed.data.id, {
    assignedToId: parsed.data.assignedToId,
  })
  revalidatePath("/", "layout")
  return { ok: true }
}

const NoteSchema = z.object({
  inquiryId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
})

export async function addInquiryNote(input: unknown): Promise<ActionResult> {
  const user = await authenticateUser().catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const parsed = NoteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  const note = await db.inquiryNote.create({
    data: { ...parsed.data, authorId: user.id },
  })
  // Logging a note on a brand-new lead moves it to Contacted
  await db.inquiry.updateMany({
    where: { id: parsed.data.inquiryId, status: "NEW" },
    data: { status: "CONTACTED" },
  })
  await audit(user.id, "note", "Inquiry", parsed.data.inquiryId)
  revalidatePath("/", "layout")
  return { ok: true, id: note.id }
}

/* ── ID & card numbers ──────────────────────────────────────────────────── */

const IdSchema = z.string().uuid()

/** Any signed-in staff member may see the full numbers; every look is logged. */
export async function revealIdData(
  inquiryId: unknown
): Promise<{ ok: true; data: IdData } | { ok: false; error: string }> {
  const user = await authenticateUser().catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const id = IdSchema.safeParse(inquiryId)
  if (!id.success) return { ok: false, error: "validation" }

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
  const user = await authenticateUser().catch(() => null)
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
  const user = await authenticateUser().catch(() => null)
  if (!user) return { ok: false, error: "forbidden" }
  const id = IdSchema.safeParse(inquiryId)
  if (!id.success) return { ok: false, error: "validation" }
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
  const user = await authenticateUser(["OWNER"]).catch(() => null)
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

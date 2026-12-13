"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import type { ActionResult } from "./catalog"

import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"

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

  await db.inquiry.update({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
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

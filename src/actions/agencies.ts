"use server"

import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { z } from "zod"

import type { ActionResult } from "./catalog"

import { CAN } from "@/lib/access"
import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  adminName: z.string().trim().min(1).max(80),
  adminEmail: z.string().trim().toLowerCase().email().max(254),
  adminPassword: z.string().min(12).max(200),
})

/** Super admin: a new agency and its first admin account */
export async function createAgency(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.createAgencies).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const p = CreateSchema.safeParse(input)
  if (!p.success)
    return {
      ok: false,
      error: "validation",
      fields: p.error.flatten().fieldErrors as Record<string, string[]>,
    }
  const v = p.data
  try {
    const agency = await db.agency.create({
      data: {
        name: v.name,
        users: {
          create: {
            name: v.adminName,
            email: v.adminEmail,
            role: "AGENCY_ADMIN",
            passwordHash: await bcrypt.hash(v.adminPassword, 12),
          },
        },
      },
    })
    await audit(me.id, "create", "Agency", agency.id, {
      name: v.name,
      admin: v.adminEmail,
    })
    revalidatePath("/", "layout")
    return { ok: true, id: agency.id }
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      return {
        ok: false,
        error: "duplicate",
        fields: { adminEmail: ["duplicate"] },
      }
    throw e
  }
}

const UpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  active: z.boolean(),
})

/** Super admin: rename, or switch the whole agency off (all its accounts) */
export async function updateAgency(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(CAN.manageAgencies).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const p = UpdateSchema.safeParse(input)
  if (!p.success) return { ok: false, error: "validation" }
  const { id, ...data } = p.data
  await db.agency.update({ where: { id }, data })
  await audit(me.id, "update", "Agency", id, data)
  revalidatePath("/", "layout")
  return { ok: true }
}

const PermissionsSchema = z.object({
  id: z.string().uuid(),
  allCarriers: z.boolean(),
  carrierIds: z.array(z.string().uuid()).max(200),
  canSendLinks: z.boolean(),
  canSeeResultNumbers: z.boolean(),
  canUseOurMailer: z.boolean(),
})

/** Staff and super admins: what an agency may do */
export async function saveAgencyPermissions(
  input: unknown
): Promise<ActionResult> {
  const me = await authenticateUser(CAN.editAgencyPermissions).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const p = PermissionsSchema.safeParse(input)
  if (!p.success) return { ok: false, error: "validation" }
  const { id, carrierIds, ...flags } = p.data
  if (!flags.allCarriers && carrierIds.length === 0)
    return {
      ok: false,
      error: "no_carriers",
      fields: { carrierIds: ["required"] },
    }
  const carriers = flags.allCarriers
    ? []
    : await db.carrier.findMany({
        where: { id: { in: carrierIds } },
        select: { id: true },
      })
  await db.agency.update({
    where: { id },
    data: { ...flags, carriers: { set: carriers } },
  })
  await audit(me.id, "permissions", "Agency", id, {
    ...flags,
    carriers: carriers.length,
  })
  revalidatePath("/", "layout")
  return { ok: true }
}

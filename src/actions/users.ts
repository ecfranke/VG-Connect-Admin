"use server"

import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { z } from "zod"

import type { Actor } from "@/lib/auth"
import type { ActionResult } from "./catalog"

import { PasswordResetSchema, UserCreateSchema } from "@/schemas/catalog-schema"

import { CAN, isAgency, managesUser } from "@/lib/access"
import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"

async function target(me: Actor, id: string) {
  const t = await db.user.findUnique({
    where: { id },
    select: { id: true, role: true, agencyId: true },
  })
  return t && managesUser(me, t) ? t : null
}

export async function createUser(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(["OWNER", "AGENCY_ADMIN"]).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = UserCreateSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: "validation",
      fields: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    }
  }
  const { password, carrierIds, agencyId, ...data } = parsed.data
  let role = data.role
  let agency: string | null = null
  if (me.role === "AGENCY_ADMIN") {
    // Agency admins only add reps to their own company
    role = "AGENCY_MEMBER"
    agency = me.agencyId
  } else if (isAgency(role)) {
    if (!agencyId)
      return {
        ok: false,
        error: "validation",
        fields: { agencyId: ["required"] },
      }
    if (!(await db.agency.findUnique({ where: { id: agencyId } })))
      return { ok: false, error: "validation" }
    agency = agencyId
  }
  const brands =
    role === "PROCESSOR"
      ? await db.carrier.findMany({
          where: { id: { in: carrierIds } },
          select: { id: true },
        })
      : []
  if (role === "PROCESSOR" && brands.length === 0)
    return {
      ok: false,
      error: "no_brands",
      fields: { carrierIds: ["required"] },
    }
  try {
    const user = await db.user.create({
      data: {
        ...data,
        role,
        agencyId: agency,
        carriers: { connect: brands },
        passwordHash: await bcrypt.hash(password, 12),
      },
    })
    await audit(me.id, "create", "User", user.id, {
      email: user.email,
      role: user.role,
    })
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      return { ok: false, error: "duplicate" }
    throw e
  }
  revalidatePath("/", "layout")
  return { ok: true }
}

const BrandsSchema = z.object({
  id: z.string().uuid(),
  carrierIds: z.array(z.string().uuid()).min(1).max(100),
})

/** Super admin: which brands a processor handles */
export async function setProcessorBrands(
  input: unknown
): Promise<ActionResult> {
  const me = await authenticateUser(CAN.manageUsers).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = BrandsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "no_brands" }
  const user = await db.user.findUnique({
    where: { id: parsed.data.id },
    select: { role: true },
  })
  if (user?.role !== "PROCESSOR") return { ok: false, error: "validation" }
  const brands = await db.carrier.findMany({
    where: { id: { in: parsed.data.carrierIds } },
    select: { id: true, name: true },
  })
  await db.user.update({
    where: { id: parsed.data.id },
    data: { carriers: { set: brands.map(({ id }) => ({ id })) } },
  })
  await audit(me.id, "brands", "User", parsed.data.id, {
    brands: brands.map((b) => b.name),
  })
  revalidatePath("/", "layout")
  return { ok: true }
}

export async function resetUserPassword(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser().catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = PasswordResetSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  if (!(await target(me, parsed.data.id)))
    return { ok: false, error: "forbidden" }

  await db.user.update({
    where: { id: parsed.data.id },
    data: {
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      failedLoginCount: 0,
      lockedUntil: null,
    },
  })
  await audit(me.id, "reset_password", "User", parsed.data.id)
  return { ok: true }
}

const ActiveSchema = z.object({ id: z.string().uuid(), active: z.boolean() })

export async function setUserActive(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser().catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = ActiveSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  if (parsed.data.id === me.id) return { ok: false, error: "self" }
  if (!(await target(me, parsed.data.id)))
    return { ok: false, error: "forbidden" }

  await db.user.update({
    where: { id: parsed.data.id },
    data: { active: parsed.data.active },
  })
  await audit(
    me.id,
    parsed.data.active ? "activate" : "deactivate",
    "User",
    parsed.data.id
  )
  revalidatePath("/", "layout")
  return { ok: true }
}

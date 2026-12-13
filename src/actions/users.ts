"use server"

import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { z } from "zod"

import type { ActionResult } from "./catalog"

import { PasswordResetSchema, UserCreateSchema } from "@/schemas/catalog-schema"

import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"

// Only the OWNER can manage staff accounts.

export async function createUser(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(["OWNER"]).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = UserCreateSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: "validation",
      fields: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    }
  }
  const { password, ...data } = parsed.data
  try {
    const user = await db.user.create({
      data: { ...data, passwordHash: await bcrypt.hash(password, 12) },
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

export async function resetUserPassword(input: unknown): Promise<ActionResult> {
  const me = await authenticateUser(["OWNER"]).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = PasswordResetSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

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
  const me = await authenticateUser(["OWNER"]).catch(() => null)
  if (!me) return { ok: false, error: "forbidden" }
  const parsed = ActiveSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }
  if (parsed.data.id === me.id) return { ok: false, error: "self" }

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

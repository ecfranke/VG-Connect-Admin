"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import type { HomeCopyKey } from "@/data/home-copy"
import type { Role } from "@prisma/client"

import { HOME_COPY_KEYS, maxLength } from "@/data/home-copy"

import {
  CarrierSchema,
  InternetPlanSchema,
  MobilePlanSchema,
  PromotionSchema,
  SiteSettingSchema,
  StoreSchema,
} from "@/schemas/catalog-schema"

import { CAN } from "@/lib/access"
import { audit, authenticateUser } from "@/lib/auth"
import { db } from "@/lib/prisma"
import { revalidateWeb } from "@/lib/revalidate-web"

export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; fields?: Record<string, string[]> }

async function run<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
  fn: (data: z.output<T>, userId: string) => Promise<string | undefined>,
  roles: Role[] = CAN.editCatalog
): Promise<ActionResult> {
  let userId: string
  try {
    userId = (await authenticateUser(roles)).id
  } catch {
    return { ok: false, error: "forbidden" }
  }
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: "validation",
      fields: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    }
  }
  try {
    const id = await fn(parsed.data, userId)
    revalidatePath("/", "layout")
    revalidateWeb()
    return { ok: true, id }
  } catch (e) {
    const code = (e as { code?: string })?.code
    if (code === "P2002") return { ok: false, error: "duplicate" }
    if (code === "P2003") return { ok: false, error: "in_use" }
    console.error(e)
    return { ok: false, error: "server" }
  }
}

/* ── Carriers ─────────────────────────────────────────────────────────── */

export async function saveCarrier(input: unknown) {
  return run(CarrierSchema, input, async ({ id, ...data }, userId) => {
    const row = id
      ? await db.carrier.update({ where: { id }, data })
      : await db.carrier.create({ data })
    await audit(userId, id ? "update" : "create", "Carrier", row.id, {
      name: row.name,
    })
    return row.id
  })
}

export async function deleteCarrier(id: string) {
  return run(z.string().uuid(), id, async (carrierId, userId) => {
    const [m, i] = await Promise.all([
      db.mobilePlan.count({ where: { carrierId } }),
      db.internetPlan.count({ where: { carrierId } }),
    ])
    if (m + i > 0) throw Object.assign(new Error("in use"), { code: "P2003" })
    await db.carrier.delete({ where: { id: carrierId } })
    await audit(userId, "delete", "Carrier", carrierId)
    return undefined
  })
}

/* ── Plans ────────────────────────────────────────────────────────────── */

export async function saveMobilePlan(input: unknown) {
  return run(MobilePlanSchema, input, async ({ id, ...data }, userId) => {
    const row = id
      ? await db.mobilePlan.update({ where: { id }, data })
      : await db.mobilePlan.create({ data })
    await audit(userId, id ? "update" : "create", "MobilePlan", row.id, {
      title: row.titleEn,
      status: row.status,
    })
    return row.id
  })
}

export async function saveInternetPlan(input: unknown) {
  return run(InternetPlanSchema, input, async ({ id, ...data }, userId) => {
    const row = id
      ? await db.internetPlan.update({ where: { id }, data })
      : await db.internetPlan.create({ data })
    await audit(userId, id ? "update" : "create", "InternetPlan", row.id, {
      title: row.titleEn,
      status: row.status,
    })
    return row.id
  })
}

const DeleteSchema = z.object({
  kind: z.enum(["mobile", "internet", "promotion", "store"]),
  id: z.string().uuid(),
})

export async function deleteCatalogItem(input: unknown) {
  return run(DeleteSchema, input, async ({ kind, id }, userId) => {
    if (kind === "mobile") await db.mobilePlan.delete({ where: { id } })
    if (kind === "internet") await db.internetPlan.delete({ where: { id } })
    if (kind === "promotion") await db.promotion.delete({ where: { id } })
    if (kind === "store") await db.store.delete({ where: { id } })
    await audit(userId, "delete", kind, id)
    return undefined
  })
}

/* ── Deals ────────────────────────────────────────────────────────────── */

export async function savePromotion(input: unknown) {
  return run(
    PromotionSchema,
    input,
    async ({ id, mobilePlanIds, internetPlanIds, ...data }, userId) => {
      // Ignore IDs that no longer exist (deleted while the form was open)
      const [mobile, internet] = await Promise.all([
        db.mobilePlan.findMany({
          where: { id: { in: mobilePlanIds } },
          select: { id: true },
        }),
        db.internetPlan.findMany({
          where: { id: { in: internetPlanIds } },
          select: { id: true },
        }),
      ])
      const links = {
        mobilePlans: { set: mobile },
        internetPlans: { set: internet },
      }
      const row = id
        ? await db.promotion.update({
            where: { id },
            data: { ...data, ...links },
          })
        : await db.promotion.create({
            data: {
              ...data,
              mobilePlans: { connect: mobile },
              internetPlans: { connect: internet },
            },
          })
      await audit(userId, id ? "update" : "create", "Promotion", row.id, {
        title: row.titleEn,
        status: row.status,
        plans: mobile.length + internet.length,
      })
      return row.id
    }
  )
}

/* ── Stores ───────────────────────────────────────────────────────────── */

export async function saveStore(input: unknown) {
  return run(StoreSchema, input, async ({ id, ...data }, userId) => {
    const row = id
      ? await db.store.update({ where: { id }, data })
      : await db.store.create({ data })
    await audit(userId, id ? "update" : "create", "Store", row.id, {
      name: row.nameEn,
    })
    return row.id
  })
}

/* ── Site settings ────────────────────────────────────────────────────── */

export async function saveSiteSettings(input: unknown) {
  return run(
    SiteSettingSchema,
    input,
    async (data, userId) => {
      await db.siteSetting.upsert({
        where: { id: "site" },
        create: { id: "site", ...data },
        update: data,
      })
      await audit(userId, "update", "SiteSetting", "site")
      return "site"
    },
    CAN.siteSettings
  )
}

/* ── Home page copy (官网文案) ───────────────────────────────────────── */

const copyLang = z.object(
  Object.fromEntries(
    HOME_COPY_KEYS.map((k) => [
      k,
      z
        .string()
        .trim()
        .max(maxLength(k))
        // One line each: the site breaks lines by itself
        .transform((v) => v.replace(/\s*\n\s*/g, " "))
        .optional(),
    ])
  ) as Record<HomeCopyKey, z.ZodOptional<z.ZodEffects<z.ZodString, string>>>
)
const HomeCopySchema = z.object({ zh: copyLang, en: copyLang })

export async function saveHomeCopy(input: unknown) {
  return run(
    HomeCopySchema,
    input,
    async (data, userId) => {
      // Keep only what was filled in; an empty text means the default
      const clean = (o: Record<string, string | undefined>) =>
        Object.fromEntries(Object.entries(o).filter(([, v]) => v))
      const homeCopy = { zh: clean(data.zh), en: clean(data.en) }
      await db.siteSetting.upsert({
        where: { id: "site" },
        create: { id: "site", homeCopy },
        update: { homeCopy },
      })
      await audit(userId, "update", "SiteSetting", "homeCopy", {
        changed:
          Object.keys(homeCopy.zh).length + Object.keys(homeCopy.en).length,
      })
      return "site"
    },
    CAN.siteSettings
  )
}

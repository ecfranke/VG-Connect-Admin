import { z } from "zod"

const text = (max: number) => z.string().trim().max(max)

/** "75GB" / "75 gb" → "75 GB": one space between the number and the unit */
export function normalizeData(s: string) {
  return s.replace(
    /(\d+(?:\.\d+)?)\s*(gb|mb|tb)(?![a-z])/gi,
    (_, n: string, unit: string) => `${n} ${unit.toUpperCase()}`
  )
}
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => (s ? s : null))

const money = z.coerce.number().min(0).max(99999)
const optMoney = z
  .union([
    z.literal(""),
    z.null(),
    z.undefined(),
    z.coerce.number().min(0).max(99999),
  ])
  .transform((v) => (v === "" || v == null ? null : Number(v)))
const optInt = z
  .union([
    z.literal(""),
    z.null(),
    z.undefined(),
    z.coerce.number().int().min(0).max(120),
  ])
  .transform((v) => (v === "" || v == null ? null : Number(v)))

/** Textarea with one item per line → string[] */
const lines = z
  .string()
  .max(4000)
  .default("")
  .transform((s) =>
    s
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20)
  )

const publish = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"])
const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #DA291C")
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((s) => (s ? s : null))
  .refine(
    (s) => s === null || /^(https:\/\/|\/)/.test(s),
    "Must start with https:// or /"
  )

export const CarrierSchema = z.object({
  id: z.string().uuid().optional(),
  name: text(60).min(1),
  nameZh: optText(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Lowercase letters, numbers and dashes only"
    )
    .max(40),
  parentName: optText(60),
  brandColor: hex,
  logoUrl: httpsUrl,
  /** SIM card fees for its mobile plans (empty = not shown) */
  simFee: optMoney,
  esimFee: optMoney,
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  active: z.boolean().default(true),
})

const planCommon = {
  id: z.string().uuid().optional(),
  /** What the customer must provide when they choose this plan */
  billing: z.enum(["PREPAID", "POSTPAID"]).default("POSTPAID"),
  carrierId: z.string().uuid({ message: "Select a carrier" }),
  titleEn: text(120).min(1),
  titleZh: optText(120),
  price: money,
  promoPrice: optMoney,
  promoMonths: optInt,
  contractMonths: optInt,
  featuresEn: lines,
  featuresZh: lines,
  badgeEn: optText(40),
  badgeZh: optText(40),
  finePrintEn: optText(500),
  finePrintZh: optText(500),
  featured: z.boolean().default(false),
  status: publish,
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
}

const promoCheck = (v: { price: number; promoPrice: number | null }) =>
  v.promoPrice === null || v.promoPrice < v.price

export const MobilePlanSchema = z
  .object({
    ...planCommon,
    dataEn: text(40).min(1).transform(normalizeData),
    dataZh: optText(40).transform((s) => (s ? normalizeData(s) : s)),
    network: z.enum(["5G+", "5G", "4G LTE"]),
    paymentOption: z.enum(["BYOD", "FINANCING", "PREPAID"]),
    /** Empty = the carrier's fee; 0 = no fee for this plan */
    simFee: optMoney,
    esimFee: optMoney,
  })
  .refine(promoCheck, {
    path: ["promoPrice"],
    message: "Promo price must be lower than the regular price",
  })

export const InternetPlanSchema = z
  .object({
    ...planCommon,
    technology: z.enum([
      "FIBRE",
      "CABLE",
      "DSL",
      "FIXED_WIRELESS",
      "SATELLITE",
    ]),
    downloadMbps: z.coerce.number().int().min(1).max(100000),
    uploadMbps: z.coerce.number().int().min(1).max(100000),
    dataCapEn: text(40).min(1).default("Unlimited"),
    dataCapZh: optText(40),
  })
  .refine(promoCheck, {
    path: ["promoPrice"],
    message: "Promo price must be lower than the regular price",
  })

const optDate = z
  .union([z.literal(""), z.null(), z.undefined(), z.coerce.date()])
  .transform((v) => (v === "" || v == null ? null : v))

export const PromotionSchema = z
  .object({
    id: z.string().uuid().optional(),
    carrierId: z
      .union([z.literal(""), z.literal("all"), z.null(), z.string().uuid()])
      .transform((v) => (v && v !== "all" ? v : null)),
    titleEn: text(120).min(1),
    titleZh: optText(120),
    subtitleEn: optText(200),
    subtitleZh: optText(200),
    highlightEn: optText(24),
    highlightZh: optText(24),
    highlightNoteEn: optText(60),
    highlightNoteZh: optText(60),
    bodyEn: optText(1000),
    bodyZh: optText(1000),
    category: z.enum(["mobile", "internet", "bundle"]),
    ctaLabelEn: optText(30),
    ctaLabelZh: optText(30),
    theme: z.enum(["light", "dark", "accent"]),
    startsAt: optDate,
    endsAt: optDate,
    featured: z.boolean().default(false),
    status: publish,
    sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
    /** "none" = standalone deal; "plans" = the button opens one of these plans */
    planMode: z.enum(["none", "plans"]).default("none"),
    mobilePlanIds: z.array(z.string().uuid()).max(50).default([]),
    internetPlanIds: z.array(z.string().uuid()).max(50).default([]),
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.startsAt < v.endsAt, {
    path: ["endsAt"],
    message: "End date must be after the start date",
  })
  .refine(
    (v) =>
      v.planMode === "none" ||
      (v.category !== "internet" ? v.mobilePlanIds.length : 0) +
        (v.category !== "mobile" ? v.internetPlanIds.length : 0) >
        0,
    { path: ["planMode"], message: "Pick at least one plan" }
  )
  .transform(({ planMode, ...v }) =>
    // Only keep the plan types the category allows; standalone keeps none
    planMode === "none"
      ? { ...v, mobilePlanIds: [], internetPlanIds: [] }
      : {
          ...v,
          mobilePlanIds: v.category === "internet" ? [] : v.mobilePlanIds,
          internetPlanIds: v.category === "mobile" ? [] : v.internetPlanIds,
        }
  )

export const StoreSchema = z.object({
  id: z.string().uuid().optional(),
  nameEn: text(100).min(1),
  nameZh: optText(100),
  address: text(200).min(1),
  city: text(80).min(1),
  province: text(2).min(2).toUpperCase(),
  postalCode: optText(10),
  phone: optText(30),
  hoursEn: optText(300),
  hoursZh: optText(300),
  mapUrl: httpsUrl,
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
})

export const SiteSettingSchema = z.object({
  storeNameEn: text(80).min(1),
  storeNameZh: text(80).min(1),
  taglineEn: text(200),
  taglineZh: text(200),
  phone: optText(30),
  email: z
    .string()
    .trim()
    .max(254)
    .optional()
    .nullable()
    .transform((s) => (s ? s : null))
    .refine(
      (s) => s === null || z.string().email().safeParse(s).success,
      "Invalid email"
    ),
  disclaimerEn: optText(1000),
  disclaimerZh: optText(1000),
})

export const UserCreateSchema = z.object({
  name: text(80).min(1),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum([
    "OWNER",
    "STAFF",
    "ADMIN",
    "AGENCY_ADMIN",
    "AGENCY_MEMBER",
    "PROCESSOR",
  ]),
  password: z.string().min(12).max(200),
  /** Agency accounts */
  agencyId: z.string().uuid().optional(),
  /** Processors: the brands they handle */
  carrierIds: z.array(z.string().uuid()).max(100).default([]),
})

export const PasswordResetSchema = z.object({
  id: z.string().uuid(),
  password: z.string().min(12).max(200),
})

export type CarrierInput = z.input<typeof CarrierSchema>
export type MobilePlanInput = z.input<typeof MobilePlanSchema>
export type InternetPlanInput = z.input<typeof InternetPlanSchema>
export type PromotionInput = z.input<typeof PromotionSchema>
export type StoreInput = z.input<typeof StoreSchema>
export type SiteSettingInput = z.input<typeof SiteSettingSchema>

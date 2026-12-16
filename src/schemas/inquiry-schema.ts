import { z } from "zod"

const clean = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    // strip control characters
    .transform((s) =>
      s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    )

const optional = (max: number) =>
  clean(max)
    .optional()
    .nullable()
    .transform((s) => (s ? s : null))

// Canadian / North American phone: keep digits, allow +1
const phone = z
  .string()
  .trim()
  .max(30)
  .transform((s) => s.replace(/[^\d+]/g, ""))
  .refine((s) => /^\+?1?\d{10}$/.test(s), "Invalid phone number")

const postal = z
  .string()
  .trim()
  .max(10)
  .transform((s) => s.toUpperCase().replace(/\s+/g, ""))
  .refine(
    (s) => s === "" || /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(s),
    "Invalid postal code"
  )
  .optional()
  .nullable()
  .transform((s) => (s ? `${s.slice(0, 3)} ${s.slice(3)}` : null))

export const PROVINCES = [
  "AB",
  "BC",
  "MB",
  "NB",
  "NL",
  "NS",
  "NT",
  "NU",
  "ON",
  "PE",
  "QC",
  "SK",
  "YT",
] as const

export const DOMESTIC_ID_TYPES = [
  "DRIVERS_LICENCE",
  "PROVINCIAL_PHOTO_ID",
  "PR_CARD",
  "CANADIAN_PASSPORT",
] as const

/** Today in Toronto as YYYY-MM-DD (dates are compared as strings) */
export function torontoToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    // A real calendar date (Date.parse accepts 2026-02-31)
    const [y, m, d] = s.split("-").map(Number)
    const t = new Date(Date.UTC(y, m - 1, d))
    return (
      t.getUTCFullYear() === y &&
      t.getUTCMonth() === m - 1 &&
      t.getUTCDate() === d
    )
  }, "Invalid date")

/** An ID that hasn't expired yet (and isn't absurdly far ahead) */
const futureDate = isoDate.refine((s) => {
  const today = torontoToday()
  return s >= today && s <= `${Number(today.slice(0, 4)) + 30}${today.slice(4)}`
}, "Expired")

/** Luhn check: catches typos in card numbers */
export function luhnOk(digits: string) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
  }
  return sum % 10 === 0
}

const cardNumber = z
  .string()
  .trim()
  .max(30)
  .transform((s) => s.replace(/[\s-]/g, ""))
  .refine((s) => /^\d{13,19}$/.test(s) && luhnOk(s), "Invalid card number")

/** "MM/YY" (or MM/YYYY), not in the past */
const cardExpiry = z
  .string()
  .trim()
  .max(7)
  .transform((s, ctx) => {
    const m = /^(\d{1,2})\s*\/\s*(\d{2}|\d{4})$/.exec(s)
    const month = m ? Number(m[1]) : 0
    const year = m ? Number(m[2].length === 2 ? `20${m[2]}` : m[2]) : 0
    if (!m || month < 1 || month > 12) {
      ctx.addIssue({ code: "custom", message: "Invalid expiry" })
      return z.NEVER
    }
    const thisMonth = torontoToday().slice(0, 7)
    const value = `${year}-${String(month).padStart(2, "0")}`
    if (value < thisMonth) {
      ctx.addIssue({ code: "custom", message: "Expired" })
      return z.NEVER
    }
    return `${String(month).padStart(2, "0")}/${String(year).slice(2)}`
  })

const docNumber = z
  .string()
  .trim()
  .max(30)
  .transform((s) => s.toUpperCase().replace(/\s+/g, " "))
  .refine((s) => /^[A-Z0-9][A-Z0-9 -]{3,29}$/.test(s), "Invalid number")

/** Fields a postpaid plan needs (validated by the API once it knows the plan) */
export const PostpaidSchema = z.object({
  birthDate: isoDate.refine((s) => {
    const today = torontoToday()
    const oldest = `${Number(today.slice(0, 4)) - 120}${today.slice(4)}`
    return s < today && s > oldest
  }, "Invalid birth date"),
  idOption: z.enum(["DOMESTIC", "FOREIGN"]),
})

/** IDs issued by a province: the customer also says which one */
export const PROVINCIAL_ID_TYPES = new Set([
  "DRIVERS_LICENCE",
  "PROVINCIAL_PHOTO_ID",
])

export const DomesticIdSchema = z.object({
  idType: z.enum(DOMESTIC_ID_TYPES),
  idRegion: z.enum(PROVINCES).optional().nullable(),
  idNumber: docNumber,
  idExpiry: futureDate,
  cardNumber,
  cardExpiry,
})

export const ForeignIdSchema = z.object({
  passportNumber: docNumber,
  passportExpiry: futureDate,
  nationality: clean(56).pipe(z.string().min(2)),
  visaNumber: docNumber,
  visaExpiry: futureDate,
})

/* ── Mobile plans: new number or port-in ─────────────────────────────────── */

const digits = (s: string) => s.replace(/[\s-]/g, "")

export const LineChoiceSchema = z.object({
  lineOption: z.enum(["NEW", "PORT"]),
})

export const NewLineSchema = z.object({
  simType: z.enum(["PHYSICAL", "ESIM"]),
})

/** Physical SIM: ICCID is optional (they may not have the card yet) */
export const PhysicalSimSchema = z.object({
  iccid: z
    .string()
    .max(30)
    .optional()
    .nullable()
    .transform((s) => (s ? digits(s) : null))
    .refine((s) => s === null || /^89\d{17,18}$/.test(s), "Invalid ICCID"),
})

export const EsimSchema = z.object({
  eid: z
    .string()
    .max(40)
    .transform(digits)
    .refine((s) => /^89\d{30}$/.test(s), "Invalid EID"),
  imei: z
    .string()
    .max(20)
    .transform(digits)
    .refine((s) => /^\d{15}$/.test(s) && luhnOk(s), "Invalid IMEI"),
})

export const PortInSchema = z.object({
  portNumber: phone,
  currentCarrier: clean(60).pipe(z.string().min(2)),
  accountNumber: z
    .string()
    .trim()
    .max(30)
    .transform((s) => s.toUpperCase().replace(/\s+/g, ""))
    .refine((s) => /^[A-Z0-9-]{4,30}$/.test(s), "Invalid account number"),
})

/** Fields every plan inquiry needs (prepaid and postpaid) */
export const PlanContactSchema = z.object({
  email: z.string().email(),
  addressLine: clean(120).pipe(z.string().min(3)),
  addressUnit: optional(20),
  city: clean(60).pipe(z.string().min(2)),
  province: z.enum(PROVINCES),
  postalCode: z.string().min(7),
})

/** Payload the public website forwards to POST /api/v1/inquiries */
export const PublicInquirySchema = z
  .object({
    type: z.enum(["MOBILE", "INTERNET", "GENERAL"]),
    planId: z.string().uuid().optional().nullable(),
    /** Given and family name (the public site since v2) */
    firstName: clean(50).optional(),
    lastName: clean(50).optional(),
    /** One combined name: older public-site versions send only this */
    name: clean(100).optional(),
    customerType: z.enum(["PERSONAL", "BUSINESS"]).default("PERSONAL"),
    companyName: optional(120),
    /** The public site's hidden anti-bot field was filled in */
    suspectedBot: z.boolean().optional(),
    /** Submitted from a staff link (see InquiryLink) */
    linkToken: z
      .string()
      .regex(/^[A-Za-z0-9_-]{32}$/)
      .optional()
      .nullable(),
    /** Link submissions: the customer ticked both boxes */
    orderConfirmed: z.boolean().optional(),
    termsAccepted: z.boolean().optional(),
    phone,
    email: z
      .string()
      .trim()
      .max(254)
      .optional()
      .nullable()
      .transform((s) => (s ? s.toLowerCase() : null))
      .refine(
        (s) => s === null || z.string().email().safeParse(s).success,
        "Invalid email"
      ),
    postalCode: postal,
    preferredContact: z.enum(["phone", "text", "email"]).default("phone"),
    preferredLanguage: z.enum(["en", "zh"]).default("en"),
    bestTime: optional(60),
    message: optional(1000),
    consent: z.literal(true),
    // Plan inquiries (see PlanContactSchema / PostpaidSchema, checked in the API
    // once it knows whether the plan is prepaid or postpaid). Loose here.
    addressLine: z.string().max(200).optional().nullable(),
    addressUnit: z.string().max(40).optional().nullable(),
    city: z.string().max(100).optional().nullable(),
    province: z.string().max(4).optional().nullable(),
    birthDate: z.string().max(20).optional().nullable(),
    idOption: z.string().max(10).optional().nullable(),
    idType: z.string().max(30).optional().nullable(),
    idNumber: z.string().max(40).optional().nullable(),
    idExpiry: z.string().max(20).optional().nullable(),
    cardNumber: z.string().max(40).optional().nullable(),
    cardExpiry: z.string().max(10).optional().nullable(),
    passportNumber: z.string().max(40).optional().nullable(),
    passportExpiry: z.string().max(20).optional().nullable(),
    nationality: z.string().max(80).optional().nullable(),
    visaNumber: z.string().max(40).optional().nullable(),
    visaExpiry: z.string().max(20).optional().nullable(),
    idRegion: z.string().max(4).optional().nullable(),
    lineOption: z.string().max(10).optional().nullable(),
    simType: z.string().max(10).optional().nullable(),
    iccid: z.string().max(30).optional().nullable(),
    eid: z.string().max(40).optional().nullable(),
    imei: z.string().max(20).optional().nullable(),
    portNumber: z.string().max(30).optional().nullable(),
    currentCarrier: z.string().max(80).optional().nullable(),
    accountNumber: z.string().max(40).optional().nullable(),
    /** Client IP as seen by the public site's server (we hash it, never store it) */
    clientIp: z.string().max(64).optional().nullable(),
    userAgent: z.string().max(300).optional().nullable(),
  })
  .refine((v) => (v.firstName && v.lastName) || v.name, {
    path: ["firstName"],
  })

export type PublicInquiryInput = z.infer<typeof PublicInquirySchema>

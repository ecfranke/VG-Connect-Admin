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

/** Payload the public website forwards to POST /api/v1/inquiries */
export const PublicInquirySchema = z.object({
  type: z.enum(["MOBILE", "INTERNET", "GENERAL"]),
  planId: z.string().uuid().optional().nullable(),
  name: clean(100).pipe(z.string().min(1)),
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
  /** Client IP as seen by the public site's server (we hash it, never store it) */
  clientIp: z.string().max(64).optional().nullable(),
  userAgent: z.string().max(300).optional().nullable(),
})

export type PublicInquiryInput = z.infer<typeof PublicInquirySchema>

import { randomInt } from "node:crypto"

import { PublicInquirySchema } from "@/schemas/inquiry-schema"

import { hashIp, json, rejectUnlessInternal } from "@/lib/internal-api"
import { db } from "@/lib/prisma"

export const dynamic = "force-dynamic"

const PER_IP_PER_HOUR = 5
const GLOBAL_PER_HOUR = 300
const MAX_BODY_BYTES = 8 * 1024

// Unambiguous characters only (no 0/O, 1/I)
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
function makeReference() {
  let s = ""
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)]
  return `VG-${s}`
}

export async function POST(req: Request) {
  const rejected = rejectUnlessInternal(req)
  if (rejected) return rejected

  const raw = await req.text()
  if (raw.length > MAX_BODY_BYTES) return json({ error: "too_large" }, 413)

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ error: "invalid_json" }, 400)
  }

  const parsed = PublicInquirySchema.safeParse(body)
  if (!parsed.success) {
    return json(
      {
        error: "validation",
        fields: Object.keys(parsed.error.flatten().fieldErrors),
      },
      422
    )
  }
  const input = parsed.data
  const ipHash = hashIp(input.clientIp)
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000)

  // Second layer of rate limiting (the public site has its own first layer)
  const [ipCount, globalCount] = await Promise.all([
    ipHash
      ? db.inquiry.count({ where: { ipHash, createdAt: { gte: hourAgo } } })
      : Promise.resolve(0),
    db.inquiry.count({ where: { createdAt: { gte: hourAgo } } }),
  ])
  if (ipCount >= PER_IP_PER_HOUR || globalCount >= GLOBAL_PER_HOUR) {
    return json({ error: "rate_limited" }, 429)
  }

  // Look the plan up ourselves — never trust names/prices sent by the client
  let planTitle: string | null = null
  let carrierName: string | null = null
  if (input.planId && input.type !== "GENERAL") {
    const plan =
      input.type === "MOBILE"
        ? await db.mobilePlan.findFirst({
            where: { id: input.planId, status: "PUBLISHED" },
            include: { carrier: true },
          })
        : await db.internetPlan.findFirst({
            where: { id: input.planId, status: "PUBLISHED" },
            include: { carrier: true },
          })
    if (!plan) return json({ error: "plan_not_found" }, 422)
    planTitle = plan.titleEn
    carrierName = plan.carrier.name
  }

  // Retry on the (very unlikely) reference collision
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const inquiry = await db.inquiry.create({
        data: {
          reference: makeReference(),
          type: input.type,
          planId: input.planId ?? null,
          planTitle,
          carrierName,
          name: input.name,
          phone: input.phone,
          email: input.email,
          postalCode: input.postalCode,
          preferredContact: input.preferredContact,
          preferredLanguage: input.preferredLanguage,
          bestTime: input.bestTime,
          message: input.message,
          consent: input.consent,
          ipHash,
          userAgent: input.userAgent ?? null,
        },
        select: { reference: true },
      })
      await db.auditLog.create({
        data: {
          action: "inquiry_received",
          entity: "Inquiry",
          entityId: inquiry.reference,
        },
      })
      return json({ reference: inquiry.reference }, 201)
    } catch (e: unknown) {
      if ((e as { code?: string })?.code !== "P2002") throw e
    }
  }
  return json({ error: "server" }, 500)
}

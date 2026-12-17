import { randomInt } from "node:crypto"

import type { IdData } from "@/lib/sensitive"
import type { z } from "zod"

import {
  DomesticIdSchema,
  EsimSchema,
  ForeignIdSchema,
  LineChoiceSchema,
  NewLineSchema,
  PROVINCIAL_ID_TYPES,
  PhysicalSimSchema,
  PlanContactSchema,
  PortInSchema,
  PostpaidSchema,
  PublicInquirySchema,
} from "@/schemas/inquiry-schema"

import { hashIp, json, rejectUnlessInternal } from "@/lib/internal-api"
import { checkLicenceDob } from "@/lib/licence"
import { linkTerms } from "@/lib/link-terms"
import { SUBMIT_GRACE_MS, hashToken, linkStatus, orderInfo } from "@/lib/links"
import { fullName, splitName } from "@/lib/person-name"
import { db } from "@/lib/prisma"
import {
  hasDataKey,
  maskIdData,
  purgeExpiredIdData,
  sealAccount,
  sealIdData,
} from "@/lib/sensitive"
import { simFees } from "@/lib/sim-fee"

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

const SPAM_NOTE =
  "系统：表单里隐藏的防机器人栏被填写了，所以自动标为「垃圾信息」。如果这是真实客户，把状态改回「新询单」即可。\n" +
  "System: the form's hidden anti-bot field was filled in, so this was filed as spam. If it is a real customer, set the status back to New."

class LinkGone extends Error {}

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

  // From a staff link: the link must still be usable and match the plan, and
  // the customer must have confirmed the order and accepted the terms.
  const link = input.linkToken
    ? await db.inquiryLink.findUnique({
        where: { tokenHash: hashToken(input.linkToken) },
      })
    : null
  if (input.linkToken) {
    const now = Date.now()
    const usable =
      link &&
      (linkStatus(link) === "ACTIVE" ||
        (linkStatus(link) === "EXPIRED" &&
          link.openedAt &&
          now < link.expiresAt.getTime() + SUBMIT_GRACE_MS))
    if (!link || !usable) return json({ error: "link_inactive" }, 410)
    if (link.type !== input.type || link.planId !== input.planId)
      return json({ error: "link_mismatch" }, 422)
    const missing = [
      ...(input.orderConfirmed ? [] : ["orderConfirmed"]),
      ...(input.termsAccepted ? [] : ["termsAccepted"]),
    ]
    if (missing.length)
      return json({ error: "validation", fields: missing }, 422)
  }

  // Second layer of rate limiting (the public site has its own first layer).
  // A valid staff link skips it: the link itself is the permission.
  const [ipCount, globalCount] = await Promise.all([
    ipHash
      ? db.inquiry.count({ where: { ipHash, createdAt: { gte: hourAgo } } })
      : Promise.resolve(0),
    db.inquiry.count({ where: { createdAt: { gte: hourAgo } } }),
  ])
  if (!link && (ipCount >= PER_IP_PER_HOUR || globalCount >= GLOBAL_PER_HOUR)) {
    return json({ error: "rate_limited" }, 429)
  }

  // Look the plan up ourselves — never trust names/prices sent by the client
  let planTitle: string | null = null
  let carrierName: string | null = null
  let planPrice: number | null = null
  let billing: "PREPAID" | "POSTPAID" | null = null
  let fees: { sim: number | null; esim: number | null } | null = null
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
    planPrice = Number(plan.promoPrice ?? plan.price)
    billing = plan.billing
    if (input.type === "MOBILE")
      fees = simFees(plan as Parameters<typeof simFees>[0], plan.carrier)
  }

  // What the plan requires: prepaid → contact + full address;
  // postpaid → also date of birth and one of the two ID sets.
  const bad = new Set<string>()
  const check = <T extends z.ZodTypeAny>(schema: T, value: unknown) => {
    const r = schema.safeParse(value)
    if (!r.success) {
      for (const issue of r.error.issues) bad.add(String(issue.path[0]))
      return null
    }
    return r.data as z.infer<T>
  }
  let contact: z.infer<typeof PlanContactSchema> | null = null
  let birthDate: Date | null = null
  let idData: IdData | null = null
  if (billing) {
    contact = check(PlanContactSchema, input)
  }
  if (billing === "POSTPAID") {
    const pp = check(PostpaidSchema, input)
    if (pp) birthDate = new Date(`${pp.birthDate}T00:00:00Z`)
    if (pp?.idOption === "DOMESTIC") {
      const v = check(DomesticIdSchema, input)
      const provincial = v ? PROVINCIAL_ID_TYPES.has(v.idType) : false
      if (v && provincial && !v.idRegion) bad.add("idRegion")
      else if (v)
        idData = {
          option: "DOMESTIC",
          id: {
            type: v.idType,
            number: v.idNumber,
            expiry: v.idExpiry,
            region: provincial ? v.idRegion : null,
          },
          card: { number: v.cardNumber, expiry: v.cardExpiry },
        }
    } else if (pp?.idOption === "FOREIGN") {
      const v = check(ForeignIdSchema, input)
      if (v)
        idData = {
          option: "FOREIGN",
          passport: {
            number: v.passportNumber,
            expiry: v.passportExpiry,
            nationality: v.nationality,
          },
          visa: { number: v.visaNumber, expiry: v.visaExpiry },
        }
    }
  }
  // Mobile plans: new number (physical SIM / eSIM) or bring your number
  let line: {
    lineOption: "NEW" | "PORT"
    simType?: "PHYSICAL" | "ESIM"
    iccid?: string | null
    eid?: string
    imei?: string
    portNumber?: string
    currentCarrier?: string
    accountNumber?: string
  } | null = null
  if (billing && input.type === "MOBILE") {
    // Both a new number and a ported one need a SIM: physical (ICCID
    // optional) or eSIM (EID + IMEI). Porting also needs the number,
    // current carrier and account number.
    const choice = check(LineChoiceSchema, input)
    const n = check(NewLineSchema, input)
    const sim =
      n?.simType === "PHYSICAL"
        ? (() => {
            const p = check(PhysicalSimSchema, input)
            return p ? { simType: "PHYSICAL" as const, iccid: p.iccid } : null
          })()
        : n?.simType === "ESIM"
          ? (() => {
              const e = check(EsimSchema, input)
              return e ? { simType: "ESIM" as const, ...e } : null
            })()
          : null
    const port =
      choice?.lineOption === "PORT" ? check(PortInSchema, input) : undefined
    if (choice && sim && port !== null)
      line = { lineOption: choice.lineOption, ...sim, ...(port ?? {}) }
  }

  const business = input.customerType === "BUSINESS"
  if (business && (input.companyName ?? "").length < 2) bad.add("companyName")

  if (bad.size > 0) {
    return json({ error: "validation", fields: [...bad] }, 422)
  }
  if ((idData || line?.accountNumber) && !hasDataKey()) {
    // Never store ID / card numbers unencrypted
    console.error(
      "DATA_ENCRYPTION_KEY is missing — refusing to store a postpaid inquiry"
    )
    return json({ error: "unavailable" }, 503)
  }
  const sealed = idData ? sealIdData(idData) : null
  // Driver's licence: does the number agree with the birth date? (flag only)
  const dobCheck =
    idData?.option === "DOMESTIC" &&
    idData.id.type === "DRIVERS_LICENCE" &&
    birthDate
      ? checkLicenceDob(
          idData.id.region,
          idData.id.number,
          birthDate.toISOString().slice(0, 10)
        )
      : undefined
  const masked = idData ? maskIdData(idData, dobCheck) : null
  const account = line?.accountNumber ?? null
  await purgeExpiredIdData()

  // What the customer confirmed and the terms they accepted, as they were,
  // in the language the page showed them
  const shownIn = input.preferredLanguage === "zh" ? "zh" : "en"
  const linkData = link
    ? {
        // ENTRY = our staff / an agency filled the form in themselves (代填)
        source: link.selfEntry ? "ENTRY" : "LINK",
        agencyId: link.agencyId,
        placedById: link.createdById,
        orderInfo:
          (await orderInfo(link.type, link.planId, shownIn, link.note)) ??
          undefined,
        termsText: linkTerms(
          shownIn,
          await db.siteSetting.findUnique({
            where: { id: "site" },
            select: { linkTermsZh: true, linkTermsEn: true },
          })
        ),
        termsAcceptedAt: new Date(),
      }
    : {}

  // Given + family name; an older public site sends one combined name
  const split =
    input.firstName && input.lastName
      ? { firstName: input.firstName, lastName: input.lastName }
      : splitName(input.name ?? "")
  const names = {
    ...split,
    name: fullName(split.firstName, split.lastName),
  }

  // Retry on the (very unlikely) reference collision
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const data = {
        reference: makeReference(),
        type: input.type,
        planId: input.planId ?? null,
        planTitle,
        carrierName,
        planPrice,
        ...names,
        customerType: input.customerType,
        companyName: business ? input.companyName : null,
        phone: input.phone,
        email: input.email,
        postalCode: input.postalCode,
        planBilling: billing,
        ...(contact
          ? {
              email: contact.email,
              addressLine: contact.addressLine,
              addressUnit: contact.addressUnit,
              city: contact.city,
              province: contact.province,
            }
          : {}),
        birthDate,
        idOption: idData?.option ?? null,
        idMasked: masked ?? undefined,
        idDataEnc: sealed,
        lineOption: line?.lineOption ?? null,
        simType: line?.simType ?? null,
        // One-time SIM fee for the SIM they chose (new number or port-in)
        simFee:
          line?.simType === "PHYSICAL"
            ? (fees?.sim ?? null)
            : line?.simType === "ESIM"
              ? (fees?.esim ?? null)
              : null,
        iccid: line?.iccid ?? null,
        eid: line?.eid ?? null,
        imei: line?.imei ?? null,
        portNumber: line?.portNumber ?? null,
        currentCarrier: line?.currentCarrier ?? null,
        portAccountEnc: account ? sealAccount(account) : null,
        portAccountLast4: account ? account.slice(-4) : null,
        preferredContact: input.preferredContact,
        preferredLanguage: input.preferredLanguage,
        bestTime: input.bestTime,
        message: input.message,
        consent: input.consent,
        ipHash,
        userAgent: input.userAgent ?? null,
        // Hidden anti-bot field filled in: keep it, but file it as spam so a
        // real customer (e.g. browser autofill) can still be found and restored
        ...(input.suspectedBot
          ? {
              status: "SPAM" as const,
              closedAt: new Date(),
              notes: { create: { body: SPAM_NOTE } },
            }
          : {}),
        ...linkData,
      }
      const placed = {
        create: { type: "PLACED", actorId: link?.createdById ?? null },
      }
      const inquiry = link
        ? // One use only: mark the link used in the same transaction, and only
          // if nobody beat us to it
          await db.$transaction(async (tx) => {
            const claimed = await tx.inquiryLink.updateMany({
              where: { id: link.id, usedAt: null, revokedAt: null },
              data: { usedAt: new Date() },
            })
            if (claimed.count !== 1) throw new LinkGone()
            if (link.replacesId) {
              // Replacement for a returned order: new details replace the old
              // ones, and it goes back to New for dispatch
              const {
                reference: _ref,
                status: _s,
                closedAt: _c,
                notes: _n,
                // The order keeps its agency and who placed it
                agencyId: _a,
                placedById: _p,
                ...fresh
              } = data as typeof data & {
                status?: unknown
                closedAt?: unknown
                notes?: unknown
                agencyId?: unknown
                placedById?: unknown
              }
              const replaced = await tx.inquiry.updateMany({
                where: { id: link.replacesId, status: "RETURNED" },
                data: {
                  ...fresh,
                  status: "NEW",
                  closedAt: null,
                  idPurgedAt: null,
                  processorId: null,
                  resultPhone: null,
                  resultAccount: null,
                  resultNote: null,
                  resultAt: null,
                  returnReason: null,
                },
              })
              if (replaced.count !== 1) throw new LinkGone()
              await tx.inquiryEvent.create({
                data: {
                  inquiryId: link.replacesId,
                  type: "REPLACED",
                  actorId: link.createdById,
                },
              })
              await tx.inquiryLink.update({
                where: { id: link.id },
                data: { inquiryId: link.replacesId },
              })
              return tx.inquiry.findUniqueOrThrow({
                where: { id: link.replacesId },
                select: { id: true, reference: true },
              })
            }
            const created = await tx.inquiry.create({
              data: { ...data, events: placed },
              select: { id: true, reference: true },
            })
            await tx.inquiryLink.update({
              where: { id: link.id },
              data: { inquiryId: created.id },
            })
            return created
          })
        : await db.inquiry.create({
            data: { ...data, events: placed },
            select: { reference: true },
          })
      await db.auditLog.create({
        data: {
          action: "inquiry_received",
          entity: "Inquiry",
          entityId: inquiry.reference,
          ...(link ? { detail: { link: link.id } } : {}),
        },
      })
      return json({ reference: inquiry.reference }, 201)
    } catch (e: unknown) {
      if (e instanceof LinkGone) return json({ error: "link_inactive" }, 410)
      if ((e as { code?: string })?.code !== "P2002") throw e
    }
  }
  return json({ error: "server" }, 500)
}

import "server-only"

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

import type { DobCheck } from "@/lib/licence"

import { db } from "@/lib/prisma"

/**
 * Customer ID and credit card numbers.
 *
 * - Encrypted with AES-256-GCM using DATA_ENCRYPTION_KEY (32 random bytes,
 *   base64). This key is separate from NEXTAUTH_SECRET so rotating the login
 *   secret never touches customer data. Lose the key → the numbers can't be
 *   read again (that's the point), so keep a copy somewhere safe.
 * - Only a masked summary (type + last 4) is stored in the clear.
 * - Card security codes (CVV) are never accepted or stored.
 * - Deleted RETENTION_DAYS after the inquiry is closed (Won / Lost / Spam).
 */

export const RETENTION_DAYS = 30
const AAD = Buffer.from("vg-connect/inquiry-id-data/v1")
const AAD_ACCOUNT = Buffer.from("vg-connect/port-account/v1")

export type DomesticIdType =
  | "DRIVERS_LICENCE"
  | "PROVINCIAL_PHOTO_ID"
  | "PR_CARD"
  | "CANADIAN_PASSPORT"

export type IdData =
  | {
      option: "DOMESTIC"
      id: {
        type: DomesticIdType
        number: string
        expiry: string
        /** Issuing province (driver's licence / provincial photo ID) */
        region?: string | null
      }
      card: { number: string; expiry: string }
    }
  | {
      option: "FOREIGN"
      passport: { number: string; expiry: string; nationality: string }
      visa: { number: string; expiry: string }
    }

/** What can be shown without "Show full numbers" */
export type IdMasked =
  | {
      option: "DOMESTIC"
      idType: DomesticIdType
      idRegion?: string | null
      /** Driver's licence number vs. birth date (see lib/licence.ts) */
      dobCheck?: DobCheck
      idLast4: string
      cardBrand: string
      cardLast4: string
    }
  | {
      option: "FOREIGN"
      nationality: string
      passportLast4: string
      visaLast4: string
    }

function key() {
  const raw = process.env.DATA_ENCRYPTION_KEY ?? ""
  const k = Buffer.from(raw, "base64")
  if (k.length !== 32) {
    throw new Error(
      "DATA_ENCRYPTION_KEY must be 32 random bytes in base64 (openssl rand -base64 32)"
    )
  }
  return k
}

export function hasDataKey() {
  try {
    key()
    return true
  } catch {
    return false
  }
}

function seal(text: string, aad: Buffer) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  cipher.setAAD(aad)
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()])
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    body.toString("base64url"),
  ].join(".")
}

function open(sealed: string, aad: Buffer) {
  const [v, iv, tag, body] = sealed.split(".")
  if (v !== "v1" || !iv || !tag || !body) throw new Error("bad sealed data")
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url")
  )
  decipher.setAAD(aad)
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]).toString("utf8")
}

export const sealIdData = (data: IdData) => seal(JSON.stringify(data), AAD)
export const openIdData = (sealed: string) =>
  JSON.parse(open(sealed, AAD)) as IdData

/** Port-in: the account number at the customer's current carrier */
export const sealAccount = (n: string) => seal(n, AAD_ACCOUNT)
export const openAccount = (sealed: string) => open(sealed, AAD_ACCOUNT)

const last4 = (s: string) => s.replace(/[^0-9A-Za-z]/g, "").slice(-4)

export function cardBrand(number: string) {
  if (/^4/.test(number)) return "Visa"
  if (/^(5[1-5]|2[2-7])/.test(number)) return "Mastercard"
  if (/^3[47]/.test(number)) return "Amex"
  if (/^(6011|65|64[4-9])/.test(number)) return "Discover"
  return "Card"
}

export function maskIdData(data: IdData, dobCheck?: DobCheck): IdMasked {
  return data.option === "DOMESTIC"
    ? {
        option: "DOMESTIC",
        idType: data.id.type,
        idRegion: data.id.region ?? null,
        dobCheck,
        idLast4: last4(data.id.number),
        cardBrand: cardBrand(data.card.number),
        cardLast4: last4(data.card.number),
      }
    : {
        option: "FOREIGN",
        nationality: data.passport.nationality,
        passportLast4: last4(data.passport.number),
        visaLast4: last4(data.visa.number),
      }
}

/** When this inquiry's numbers will be (or were due to be) deleted */
export function purgeDate(closedAt: Date | null) {
  return closedAt
    ? new Date(closedAt.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000)
    : null
}

/**
 * Deletes ID / card / carrier account numbers of inquiries closed more than RETENTION_DAYS ago.
 * Cheap (one indexed UPDATE), so it runs whenever inquiries are listed,
 * opened or received — no cron job needed.
 */
export async function purgeExpiredIdData() {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000)
  const { count } = await db.inquiry.updateMany({
    where: {
      closedAt: { lt: cutoff },
      OR: [{ idDataEnc: { not: null } }, { portAccountEnc: { not: null } }],
    },
    data: { idDataEnc: null, portAccountEnc: null, idPurgedAt: new Date() },
  })
  if (count > 0) {
    await db.auditLog.create({
      data: {
        action: "purge_sensitive",
        entity: "Inquiry",
        detail: { count, retentionDays: RETENTION_DAYS },
      },
    })
  }
  return count
}

/**
 * Small secrets that aren't customer ID data (a link token, the SMTP app
 * password). `purpose` keeps one kind of ciphertext from being accepted as
 * another.
 */
export function sealSecret(text: string, purpose: string) {
  return seal(text, Buffer.from(`vg-connect/${purpose}/v1`))
}
export function openSecret(sealed: string, purpose: string) {
  return open(sealed, Buffer.from(`vg-connect/${purpose}/v1`))
}

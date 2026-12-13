import "server-only"

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"

// RFC 6238 TOTP (SHA-1, 6 digits, 30-second steps) — what Google
// Authenticator, Microsoft Authenticator, 1Password etc. all use.

const STEP_SECONDS = 30
const DIGITS = 6
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

export function base32Encode(buf: Buffer) {
  let bits = 0
  let value = 0
  let out = ""
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(str: string) {
  const clean = str.toUpperCase().replace(/[\s=-]/g, "")
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch)
    if (idx < 0) throw new Error("Invalid base32")
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** New random secret (160 bits, base32) */
export function generateTotpSecret() {
  return base32Encode(randomBytes(20))
}

export function hotp(secret: Buffer, counter: number) {
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(counter))
  const mac = createHmac("sha1", secret).update(msg).digest()
  const offset = mac[mac.length - 1] & 0x0f
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS
  return code.toString().padStart(DIGITS, "0")
}

export function currentStep(now = Date.now()) {
  return Math.floor(now / 1000 / STEP_SECONDS)
}

/**
 * Checks a code against the previous, current and next 30-second step
 * (allows for clock drift). Returns the matched step, or null.
 * Pass lastStep to refuse a code that was already used.
 */
export function verifyTotp(
  secretBase32: string,
  code: string,
  lastStep?: number | null,
  now = Date.now()
) {
  const clean = code.replace(/\s/g, "")
  if (!/^\d{6}$/.test(clean)) return null
  const secret = base32Decode(secretBase32)
  const step = currentStep(now)
  for (const s of [step - 1, step, step + 1]) {
    if (lastStep != null && s <= lastStep) continue
    const expected = Buffer.from(hotp(secret, s))
    if (timingSafeEqual(expected, Buffer.from(clean))) return s
  }
  return null
}

export function otpauthUri(
  secretBase32: string,
  account: string,
  issuer: string
) {
  const label = encodeURIComponent(`${issuer}:${account}`)
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  })
  return `otpauth://totp/${label}?${params}`
}

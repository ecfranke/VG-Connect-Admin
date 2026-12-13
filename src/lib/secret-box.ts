import "server-only"

import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto"

/**
 * Encrypts small secrets (TOTP keys) before they go into the database, so a
 * database dump alone can't generate sign-in codes.
 * Key = HKDF(NEXTAUTH_SECRET). Changing NEXTAUTH_SECRET makes stored TOTP
 * keys unreadable — staff would need their two-step verification reset.
 */
function key() {
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret || secret.length < 16)
    throw new Error("NEXTAUTH_SECRET is not set")
  return Buffer.from(
    hkdfSync("sha256", secret, "vg-connect", "totp-secret-v1", 32)
  )
}

export function seal(plain: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    data.toString("base64url"),
  ].join(".")
}

export function open(sealed: string) {
  const [v, iv, tag, data] = sealed.split(".")
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Bad sealed value")
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url")
  )
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8")
}

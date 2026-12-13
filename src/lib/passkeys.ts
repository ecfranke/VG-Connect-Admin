import "server-only"

// Internal helpers — deliberately NOT in a "use server" file, because every
// export of such a file becomes callable from the browser.
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from "@simplewebauthn/server"

import type { RegistrationResponseJSON } from "@simplewebauthn/server"

import { audit } from "@/lib/auth"
import { db } from "@/lib/prisma"
import { relyingParty } from "@/lib/webauthn"

export async function registrationOptionsFor(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    include: { passkeys: { select: { credentialId: true, transports: true } } },
  })
  const rp = relyingParty()
  return generateRegistrationOptions({
    rpName: rp.rpName,
    rpID: rp.rpID,
    userName: user.email,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    excludeCredentials: user.passkeys.map((p) => ({
      id: p.credentialId,
      transports: p.transports,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  })
}

export async function savePasskey(
  userId: string,
  challenge: string,
  response: RegistrationResponseJSON,
  name: unknown
) {
  const rp = relyingParty()
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: false,
    })
    if (!result.verified || !result.registrationInfo) return false
    const { credential, credentialDeviceType, credentialBackedUp } =
      result.registrationInfo
    const label =
      typeof name === "string" && name.trim()
        ? name.trim().slice(0, 40)
        : "Passkey"
    await db.passkey.create({
      data: {
        userId,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports ?? [],
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        name: label,
      },
    })
    await audit(userId, "passkey_added", "User", userId, { name: label })
    return true
  } catch {
    return false
  }
}

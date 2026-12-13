import "server-only"

/**
 * Passkeys are tied to the domain staff use to open the admin (NEXTAUTH_URL),
 * e.g. https://admin.example.com → rpID "admin.example.com".
 * Browsers only allow passkeys on HTTPS (or http://localhost for testing).
 */
export function relyingParty() {
  const url = new URL(
    process.env.NEXTAUTH_URL || process.env.BASE_URL || "http://localhost:3001"
  )
  return {
    rpID: url.hostname,
    origin: url.origin,
    rpName: "VG Connect Admin",
    secure: url.protocol === "https:" || url.hostname === "localhost",
  }
}

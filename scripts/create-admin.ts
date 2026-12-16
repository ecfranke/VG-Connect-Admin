/**
 * Create (or reset) the OWNER account.
 *
 *   pnpm create-admin --email you@example.com --name "Your Name"
 *   pnpm create-admin --check-owner   # exit 0 if an active OWNER exists, 3 if not
 *
 * A strong random password is generated and printed ONCE. Pass --password to
 * choose your own (at least 12 characters).
 */
import { randomBytes } from "node:crypto"

import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : undefined
}

async function main() {
  if (process.argv.includes("--check-owner")) {
    const db = new PrismaClient()
    const owners = await db.user.count({
      where: { role: "OWNER", active: true },
    })
    await db.$disconnect()
    process.exit(owners > 0 ? 0 : 3)
  }

  const email = arg("email")?.trim().toLowerCase()
  const name = arg("name")?.trim() || "Owner"
  const role = (arg("role")?.toUpperCase() ?? "OWNER") as
    | "OWNER"
    | "DISPATCHER"
    | "STAFF"
  let password = arg("password")

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    console.error(
      'Usage: pnpm create-admin --email you@example.com --name "Your Name"'
    )
    process.exit(1)
  }
  // Agency accounts and processors need an agency / brands: create those in the admin
  if (!["OWNER", "STAFF", "DISPATCHER"].includes(role)) {
    console.error("--role must be OWNER, STAFF or DISPATCHER")
    process.exit(1)
  }
  const generated = !password
  if (!password) password = randomBytes(15).toString("base64url")
  if (password.length < 12) {
    console.error("Password must be at least 12 characters.")
    process.exit(1)
  }

  const db = new PrismaClient()
  const passwordHash = await bcrypt.hash(password, 12)
  const user = await db.user.upsert({
    where: { email },
    create: { email, name, role, passwordHash },
    update: {
      passwordHash,
      role,
      active: true,
      failedLoginCount: 0,
      lockedUntil: null,
    },
  })
  await db.$disconnect()

  console.log(`\n✓ ${user.role} account ready: ${user.email}`)
  if (generated) {
    console.log(`  Password: ${password}`)
    console.log(
      "  Save it in your password manager now — it won't be shown again.\n"
    )
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

import bcrypt from "bcryptjs"

import type { Role } from "@prisma/client"
import type { NextAuthOptions } from "next-auth"

import { SignInSchema } from "@/schemas/sign-in-schema"

import { db } from "@/lib/prisma"

import CredentialsProvider from "next-auth/providers/credentials"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: Role
    }
  }

  interface User {
    id: string
    email: string
    name: string
    role: Role
  }
}
declare module "next-auth/jwt" {
  interface JWT {
    id: string
    email: string
    name: string
    role: Role
  }
}

const MAX_FAILED_ATTEMPTS = 5
const LOCK_MINUTES = 15
// A real bcrypt hash used to keep response time constant when the email doesn't exist
const DUMMY_HASH =
  "$2a$12$8MkW5DyMvwAdfHF5dXRNx.p848axMykhLNgqPdmFCCzEGR68Yl4NO"

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials) {
        const parsed = SignInSchema.safeParse(credentials)
        if (!parsed.success) throw new Error("INVALID")

        const email = parsed.data.email.toLowerCase().trim()
        const user = await db.user.findUnique({ where: { email } })

        // Always run bcrypt so timing doesn't reveal whether the email exists
        const ok = await bcrypt.compare(
          parsed.data.password,
          user?.passwordHash ?? DUMMY_HASH
        )

        if (!user || !user.active) throw new Error("INVALID")

        if (user.lockedUntil && user.lockedUntil > new Date()) {
          throw new Error("LOCKED")
        }

        if (!ok) {
          const failed = user.failedLoginCount + 1
          await db.user.update({
            where: { id: user.id },
            data: {
              failedLoginCount: failed >= MAX_FAILED_ATTEMPTS ? 0 : failed,
              lockedUntil:
                failed >= MAX_FAILED_ATTEMPTS
                  ? new Date(Date.now() + LOCK_MINUTES * 60_000)
                  : null,
            },
          })
          await db.auditLog.create({
            data: {
              userId: user.id,
              action: "login_failed",
              entity: "User",
              entityId: user.id,
            },
          })
          throw new Error(failed >= MAX_FAILED_ATTEMPTS ? "LOCKED" : "INVALID")
        }

        await db.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: 0,
            lockedUntil: null,
            lastLoginAt: new Date(),
          },
        })
        await db.auditLog.create({
          data: {
            userId: user.id,
            action: "login",
            entity: "User",
            entityId: user.id,
          },
        })

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        }
      },
    }),
  ],
  pages: {
    signIn: "/sign-in",
  },
  session: {
    strategy: "jwt",
    // Staff sessions expire after a working day
    maxAge: 12 * 60 * 60,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.name = user.name
        token.email = user.email
        token.role = user.role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id
        session.user.name = token.name
        session.user.email = token.email
        session.user.role = token.role
      }
      return session
    },
  },
}

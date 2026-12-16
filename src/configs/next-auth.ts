import type { Role } from "@prisma/client"
import type { NextAuthOptions } from "next-auth"

import { clientIpHash, consumeTicket } from "@/lib/login-security"
import { db } from "@/lib/prisma"

import CredentialsProvider from "next-auth/providers/credentials"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: Role
      sv: number
    }
  }

  interface User {
    id: string
    email: string
    name: string
    role: Role
    sv: number
  }
}
declare module "next-auth/jwt" {
  interface JWT {
    id: string
    email: string
    name: string
    role: Role
    /** User.sessionVersion when this login was made */
    sv: number
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      // The password and any second factor are checked step by step in
      // actions/login.ts. Here we only accept a single-use ticket that has
      // reached the "done" stage, from the same IP that started the sign-in.
      credentials: { token: { type: "text" } },
      async authorize(credentials) {
        const ipHash = await clientIpHash()
        const ticket = await consumeTicket(credentials?.token, "done", ipHash)
        if (!ticket) throw new Error("EXPIRED")

        const user = await db.user.findUnique({
          where: { id: ticket.userId },
          include: { agency: { select: { active: true } } },
        })
        if (
          !user ||
          !user.active ||
          user.deletedAt ||
          (user.agency && !user.agency.active)
        )
          throw new Error("INVALID")

        await db.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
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
          sv: user.sessionVersion,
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
        token.sv = user.sv
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id
        session.user.name = token.name
        session.user.email = token.email
        session.user.role = token.role
        session.user.sv = token.sv ?? 0
      }
      return session
    },
  },
}

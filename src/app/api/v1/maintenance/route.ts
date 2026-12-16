import { NextResponse } from "next/server"

import { rejectUnlessInternal } from "@/lib/internal-api"
import { db } from "@/lib/prisma"
import { purgeExpiredIdData } from "@/lib/sensitive"

/**
 * Daily housekeeping, called by the vg-connect-admin-maintenance timer:
 * deletes ID / card / account numbers 30 days after an order closed (so it
 * happens even when nobody opens the admin), and old sign-in attempts.
 */
export async function POST(req: Request) {
  const rejected = rejectUnlessInternal(req)
  if (rejected) return rejected
  const purged = await purgeExpiredIdData()
  const { count: attempts } = await db.loginAttempt.deleteMany({
    where: {
      createdAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    },
  })
  return NextResponse.json({ purged, attempts })
}

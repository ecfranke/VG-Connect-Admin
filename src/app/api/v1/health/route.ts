import { json, rejectUnlessInternal } from "@/lib/internal-api"
import { db } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const rejected = rejectUnlessInternal(req)
  if (rejected) return rejected
  await db.$queryRaw`SELECT 1`
  return json({ ok: true })
}

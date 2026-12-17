import { json, rejectUnlessInternal } from "@/lib/internal-api"
import { db } from "@/lib/prisma"
import { simFees } from "@/lib/sim-fee"

export const dynamic = "force-dynamic"

const num = (d: unknown) => (d == null ? null : Number(d))

/**
 * Everything the public website needs, in one call:
 * carriers, published plans, live deals, stores and site settings.
 * Only PUBLISHED / active rows are returned — drafts never leave the admin.
 */
export async function GET(req: Request) {
  const rejected = rejectUnlessInternal(req)
  if (rejected) return rejected

  const now = new Date()
  const [carriers, mobilePlans, internetPlans, promotions, stores, settings] =
    await Promise.all([
      db.carrier.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          nameZh: true,
          parentName: true,
          brandColor: true,
          logoUrl: true,
          simFee: true,
          esimFee: true,
        },
      }),
      db.mobilePlan.findMany({
        where: { status: "PUBLISHED", carrier: { active: true } },
        orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
        include: { carrier: { select: { simFee: true, esimFee: true } } },
      }),
      db.internetPlan.findMany({
        where: { status: "PUBLISHED", carrier: { active: true } },
        orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
      }),
      db.promotion.findMany({
        where: {
          status: "PUBLISHED",
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        include: {
          mobilePlans: { select: { id: true } },
          internetPlans: { select: { id: true } },
        },
      }),
      db.store.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
      }),
      // Public fields only: never the mailbox settings or password
      db.siteSetting.findUnique({
        where: { id: "site" },
        select: {
          storeNameEn: true,
          storeNameZh: true,
          taglineEn: true,
          taglineZh: true,
          phone: true,
          email: true,
          disclaimerEn: true,
          disclaimerZh: true,
          homeCopy: true,
        },
      }),
    ])

  const strip = <T extends { createdAt: Date; updatedAt: Date }>(row: T) => {
    const { createdAt: _c, updatedAt: _u, ...rest } = row
    return rest
  }

  return json({
    generatedAt: now.toISOString(),
    settings,
    carriers: carriers.map((c) => ({
      ...c,
      simFee: num(c.simFee),
      esimFee: num(c.esimFee),
    })),
    mobilePlans: mobilePlans.map(({ carrier, ...p }) => {
      // The plan's own SIM fees, else the carrier's; 0 or none = not shown
      const fees = simFees(p, carrier)
      return {
        ...strip(p),
        price: num(p.price),
        promoPrice: num(p.promoPrice),
        simFee: fees.sim,
        esimFee: fees.esim,
      }
    }),
    internetPlans: internetPlans.map((p) => ({
      ...strip(p),
      price: num(p.price),
      promoPrice: num(p.promoPrice),
    })),
    // Linked plan IDs; the site only uses the ones in the published lists above
    promotions: promotions.map(({ mobilePlans, internetPlans, ...p }) => ({
      ...strip(p),
      mobilePlanIds: mobilePlans.map((x) => x.id),
      internetPlanIds: internetPlans.map((x) => x.id),
    })),
    stores: stores.map(strip),
  })
}

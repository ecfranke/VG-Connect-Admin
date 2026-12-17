import type { Prisma } from "@prisma/client"

type Fees = {
  simFee: Prisma.Decimal | number | null
  esimFee: Prisma.Decimal | number | null
}

const n = (v: Prisma.Decimal | number | null) => (v == null ? null : Number(v))

/**
 * A mobile plan's SIM card fees: its own when set, else its carrier's.
 * 0 means no fee; null and 0 are both "don't show".
 */
export function simFees(plan: Fees, carrier: Fees | null) {
  const pick = (own: number | null, base: number | null) => {
    const v = own ?? base
    return v && v > 0 ? v : null
  }
  return {
    sim: pick(n(plan.simFee), n(carrier?.simFee ?? null)),
    esim: pick(n(plan.esimFee), n(carrier?.esimFee ?? null)),
  }
}

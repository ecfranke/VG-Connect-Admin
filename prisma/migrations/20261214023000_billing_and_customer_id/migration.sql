-- Prepaid / postpaid per plan, and the customer details postpaid plans need.
-- Additive only: existing rows keep working.

-- CreateEnum
CREATE TYPE "BillingType" AS ENUM ('PREPAID', 'POSTPAID');

-- AlterTable
ALTER TABLE "MobilePlan" ADD COLUMN     "billing" "BillingType" NOT NULL DEFAULT 'POSTPAID';
ALTER TABLE "InternetPlan" ADD COLUMN     "billing" "BillingType" NOT NULL DEFAULT 'POSTPAID';

-- Existing prepaid phone plans start out as prepaid
UPDATE "MobilePlan" SET "billing" = 'PREPAID' WHERE "paymentOption" = 'PREPAID';

-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "addressLine" TEXT,
ADD COLUMN     "addressUnit" TEXT,
ADD COLUMN     "birthDate" DATE,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "idDataEnc" TEXT,
ADD COLUMN     "idMasked" JSONB,
ADD COLUMN     "idOption" TEXT,
ADD COLUMN     "idPurgedAt" TIMESTAMP(3),
ADD COLUMN     "planBilling" "BillingType",
ADD COLUMN     "province" TEXT;

-- Inquiries already closed start their 30-day clock now
UPDATE "Inquiry" SET "closedAt" = "updatedAt" WHERE "status" IN ('WON', 'LOST', 'SPAM');

-- CreateIndex
CREATE INDEX "Inquiry_closedAt_idx" ON "Inquiry"("closedAt");

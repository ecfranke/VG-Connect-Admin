-- AlterEnum
BEGIN;
CREATE TYPE "InquiryStatus_new" AS ENUM ('NEW', 'DISPATCHED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'RETURNED', 'CANCELLED', 'SPAM');
ALTER TABLE "public"."Inquiry" ALTER COLUMN "status" DROP DEFAULT;
-- Old statuses: Contacted / Qualified are still waiting to be dispatched;
-- Won → Succeeded; Lost → Cancelled
ALTER TABLE "Inquiry" ALTER COLUMN "status" TYPE "InquiryStatus_new" USING (
  CASE "status"::text
    WHEN 'CONTACTED' THEN 'NEW'
    WHEN 'QUALIFIED' THEN 'NEW'
    WHEN 'WON' THEN 'SUCCEEDED'
    WHEN 'LOST' THEN 'CANCELLED'
    ELSE "status"::text
  END::"InquiryStatus_new");
ALTER TYPE "InquiryStatus" RENAME TO "InquiryStatus_old";
ALTER TYPE "InquiryStatus_new" RENAME TO "InquiryStatus";
DROP TYPE "public"."InquiryStatus_old";
ALTER TABLE "Inquiry" ALTER COLUMN "status" SET DEFAULT 'NEW';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "Role_new" AS ENUM ('OWNER', 'STAFF', 'DISPATCHER', 'AGENCY_ADMIN', 'AGENCY_MEMBER', 'PROCESSOR');
ALTER TABLE "public"."User" ALTER COLUMN "role" DROP DEFAULT;
-- Admin accounts become Staff (员工)
ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role_new" USING (
  CASE "role"::text WHEN 'ADMIN' THEN 'STAFF' ELSE "role"::text END::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "public"."Role_old";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'STAFF';
COMMIT;

-- DropIndex
DROP INDEX "InquiryLink_inquiryId_key";

-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "agencyId" TEXT,
ADD COLUMN     "dispatchCarrierId" TEXT,
ADD COLUMN     "dispatchedAt" TIMESTAMP(3),
ADD COLUMN     "placedById" TEXT,
ADD COLUMN     "processorId" TEXT,
ADD COLUMN     "resultAccount" TEXT,
ADD COLUMN     "resultAt" TIMESTAMP(3),
ADD COLUMN     "resultNote" TEXT,
ADD COLUMN     "resultPhone" TEXT,
ADD COLUMN     "returnReason" TEXT;

-- AlterTable
ALTER TABLE "InquiryLink" ADD COLUMN     "agencyId" TEXT,
ADD COLUMN     "replacesId" TEXT,
ADD COLUMN     "selfEntry" BOOLEAN NOT NULL DEFAULT false;

-- Admin 2FA requirement carries over to Staff
UPDATE "SecuritySetting" SET "requireStaff" = "requireStaff" OR "requireAdmin";

-- AlterTable
ALTER TABLE "SecuritySetting" DROP COLUMN "requireAdmin",
ADD COLUMN     "requireAgency" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "requireProcessor" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "agencyId" TEXT;

-- CreateTable
CREATE TABLE "Agency" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "allCarriers" BOOLEAN NOT NULL DEFAULT true,
    "canSendLinks" BOOLEAN NOT NULL DEFAULT true,
    "canSeeResultNumbers" BOOLEAN NOT NULL DEFAULT true,
    "canUseOurMailer" BOOLEAN NOT NULL DEFAULT false,
    "smtpProvider" TEXT,
    "smtpHost" TEXT,
    "smtpPort" INTEGER,
    "smtpSecure" BOOLEAN NOT NULL DEFAULT false,
    "smtpUser" TEXT,
    "smtpPassEnc" TEXT,
    "smtpFromName" TEXT,
    "smtpFrom" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Agency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InquiryEvent" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actorId" TEXT,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InquiryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AgencyCarriers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AgencyCarriers_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ProcessorCarriers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ProcessorCarriers_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "InquiryEvent_inquiryId_createdAt_idx" ON "InquiryEvent"("inquiryId", "createdAt");

-- CreateIndex
CREATE INDEX "_AgencyCarriers_B_index" ON "_AgencyCarriers"("B");

-- CreateIndex
CREATE INDEX "_ProcessorCarriers_B_index" ON "_ProcessorCarriers"("B");

-- CreateIndex
CREATE INDEX "Inquiry_agencyId_createdAt_idx" ON "Inquiry"("agencyId", "createdAt");

-- CreateIndex
CREATE INDEX "Inquiry_dispatchCarrierId_status_idx" ON "Inquiry"("dispatchCarrierId", "status");

-- CreateIndex
CREATE INDEX "InquiryLink_agencyId_createdAt_idx" ON "InquiryLink"("agencyId", "createdAt");

-- CreateIndex
CREATE INDEX "InquiryLink_inquiryId_idx" ON "InquiryLink"("inquiryId");

-- CreateIndex
CREATE INDEX "User_agencyId_idx" ON "User"("agencyId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_placedById_fkey" FOREIGN KEY ("placedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_dispatchCarrierId_fkey" FOREIGN KEY ("dispatchCarrierId") REFERENCES "Carrier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_processorId_fkey" FOREIGN KEY ("processorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryLink" ADD CONSTRAINT "InquiryLink_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryEvent" ADD CONSTRAINT "InquiryEvent_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "Inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryEvent" ADD CONSTRAINT "InquiryEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AgencyCarriers" ADD CONSTRAINT "_AgencyCarriers_A_fkey" FOREIGN KEY ("A") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AgencyCarriers" ADD CONSTRAINT "_AgencyCarriers_B_fkey" FOREIGN KEY ("B") REFERENCES "Carrier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProcessorCarriers" ADD CONSTRAINT "_ProcessorCarriers_A_fkey" FOREIGN KEY ("A") REFERENCES "Carrier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProcessorCarriers" ADD CONSTRAINT "_ProcessorCarriers_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing orders: who placed them (link creator), and a first timeline entry
UPDATE "Inquiry" i SET "placedById" = l."createdById"
  FROM "InquiryLink" l WHERE l."inquiryId" = i."id";
INSERT INTO "InquiryEvent" ("id", "inquiryId", "type", "actorId", "createdAt")
  SELECT gen_random_uuid()::text, "id", 'PLACED', "placedById", "createdAt" FROM "Inquiry";

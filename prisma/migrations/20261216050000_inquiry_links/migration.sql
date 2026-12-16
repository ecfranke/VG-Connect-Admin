-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "orderInfo" JSONB,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'WEB',
ADD COLUMN     "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "termsText" TEXT;

-- AlterTable
ALTER TABLE "SiteSetting" ADD COLUMN     "linkTermsEn" TEXT,
ADD COLUMN     "linkTermsZh" TEXT,
ADD COLUMN     "smtpFrom" TEXT,
ADD COLUMN     "smtpFromName" TEXT,
ADD COLUMN     "smtpHost" TEXT,
ADD COLUMN     "smtpPassEnc" TEXT,
ADD COLUMN     "smtpPort" INTEGER,
ADD COLUMN     "smtpProvider" TEXT,
ADD COLUMN     "smtpSecure" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "smtpUser" TEXT;

-- CreateTable
CREATE TABLE "InquiryLink" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenEnc" TEXT NOT NULL,
    "type" "InquiryType" NOT NULL,
    "planId" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'zh',
    "name" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "openedAt" TIMESTAMP(3),
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "emailedTo" TEXT,
    "emailedAt" TIMESTAMP(3),
    "inquiryId" TEXT,

    CONSTRAINT "InquiryLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InquiryLink_tokenHash_key" ON "InquiryLink"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "InquiryLink_inquiryId_key" ON "InquiryLink"("inquiryId");

-- CreateIndex
CREATE INDEX "InquiryLink_createdAt_idx" ON "InquiryLink"("createdAt");

-- AddForeignKey
ALTER TABLE "InquiryLink" ADD CONSTRAINT "InquiryLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryLink" ADD CONSTRAINT "InquiryLink_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "Inquiry"("id") ON DELETE SET NULL ON UPDATE CASCADE;


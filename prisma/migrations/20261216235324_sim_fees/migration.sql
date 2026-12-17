-- AlterTable
ALTER TABLE "Carrier" ADD COLUMN     "esimFee" DECIMAL(8,2),
ADD COLUMN     "simFee" DECIMAL(8,2);

-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "simFee" DECIMAL(8,2);

-- AlterTable
ALTER TABLE "MobilePlan" ADD COLUMN     "esimFee" DECIMAL(8,2),
ADD COLUMN     "simFee" DECIMAL(8,2);

-- New number (physical SIM / eSIM) or port-in, for mobile plan inquiries.
-- Additive only. The carrier account number is stored encrypted.
ALTER TABLE "Inquiry" ADD COLUMN     "currentCarrier" TEXT,
ADD COLUMN     "eid" TEXT,
ADD COLUMN     "iccid" TEXT,
ADD COLUMN     "imei" TEXT,
ADD COLUMN     "lineOption" TEXT,
ADD COLUMN     "portAccountEnc" TEXT,
ADD COLUMN     "portAccountLast4" TEXT,
ADD COLUMN     "portNumber" TEXT,
ADD COLUMN     "simType" TEXT;

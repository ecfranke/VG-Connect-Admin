-- Personal / business customers
ALTER TABLE "Inquiry" ADD COLUMN "customerType" TEXT NOT NULL DEFAULT 'PERSONAL';
ALTER TABLE "Inquiry" ADD COLUMN "companyName" TEXT;

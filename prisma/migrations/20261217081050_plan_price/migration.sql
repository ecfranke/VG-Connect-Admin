-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "planPrice" DECIMAL(8,2);

-- Existing orders: the price the customer confirmed (customer links),
-- otherwise the plan's current price
UPDATE "Inquiry" SET "planPrice" = COALESCE(("orderInfo"->>'promoPrice')::numeric, ("orderInfo"->>'price')::numeric)
WHERE "planPrice" IS NULL AND "orderInfo" IS NOT NULL AND "orderInfo"->>'price' IS NOT NULL;
UPDATE "Inquiry" i SET "planPrice" = COALESCE(p."promoPrice", p."price")
FROM "MobilePlan" p WHERE i."planPrice" IS NULL AND i."type" = 'MOBILE' AND i."planId" = p."id";
UPDATE "Inquiry" i SET "planPrice" = COALESCE(p."promoPrice", p."price")
FROM "InternetPlan" p WHERE i."planPrice" IS NULL AND i."type" = 'INTERNET' AND i."planId" = p."id";

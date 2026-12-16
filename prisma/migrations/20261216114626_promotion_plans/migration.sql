-- CreateTable
CREATE TABLE "_PromotionMobilePlans" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PromotionMobilePlans_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_PromotionInternetPlans" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PromotionInternetPlans_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_PromotionMobilePlans_B_index" ON "_PromotionMobilePlans"("B");

-- CreateIndex
CREATE INDEX "_PromotionInternetPlans_B_index" ON "_PromotionInternetPlans"("B");

-- AddForeignKey
ALTER TABLE "_PromotionMobilePlans" ADD CONSTRAINT "_PromotionMobilePlans_A_fkey" FOREIGN KEY ("A") REFERENCES "MobilePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PromotionMobilePlans" ADD CONSTRAINT "_PromotionMobilePlans_B_fkey" FOREIGN KEY ("B") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PromotionInternetPlans" ADD CONSTRAINT "_PromotionInternetPlans_A_fkey" FOREIGN KEY ("A") REFERENCES "InternetPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PromotionInternetPlans" ADD CONSTRAINT "_PromotionInternetPlans_B_fkey" FOREIGN KEY ("B") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

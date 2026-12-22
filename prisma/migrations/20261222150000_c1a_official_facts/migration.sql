-- C1a official business facts (docs/plans/C1a-official-facts.md): additive only.
-- Two ImportDataset values and two new tables; no existing column changes. Rollback: down.sql.
ALTER TYPE "ImportDataset" ADD VALUE 'comptroller_mixed_beverage';
ALTER TYPE "ImportDataset" ADD VALUE 'comptroller_franchise';

-- CreateTable
CREATE TABLE "MixedBeverageReceipt" (
    "id" TEXT NOT NULL,
    "permitNumber" TEXT NOT NULL,
    "taxpayerNumber" TEXT,
    "obligationMonth" DATE NOT NULL,
    "liquorReceipts" DECIMAL(14,2),
    "wineReceipts" DECIMAL(14,2),
    "beerReceipts" DECIMAL(14,2),
    "coverChargeReceipts" DECIMAL(14,2),
    "totalReceipts" DECIMAL(14,2),
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedFromSourceAt" TIMESTAMP(3),
    "lastImportRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MixedBeverageReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FranchiseTaxpayer" (
    "id" TEXT NOT NULL,
    "taxpayerNumber" TEXT NOT NULL,
    "organizationType" TEXT,
    "sosFileNumber" TEXT,
    "sosCharterDate" DATE,
    "sosStatusCode" TEXT,
    "sosStatusDate" DATE,
    "naicsCode" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedFromSourceAt" TIMESTAMP(3),
    "lastImportRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FranchiseTaxpayer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MixedBeverageReceipt_taxpayerNumber_idx" ON "MixedBeverageReceipt"("taxpayerNumber");

-- CreateIndex
CREATE UNIQUE INDEX "MixedBeverageReceipt_permitNumber_obligationMonth_key" ON "MixedBeverageReceipt"("permitNumber", "obligationMonth");

-- CreateIndex
CREATE UNIQUE INDEX "FranchiseTaxpayer_taxpayerNumber_key" ON "FranchiseTaxpayer"("taxpayerNumber");

-- AddForeignKey
ALTER TABLE "MixedBeverageReceipt" ADD CONSTRAINT "MixedBeverageReceipt_lastImportRunId_fkey" FOREIGN KEY ("lastImportRunId") REFERENCES "ImportRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FranchiseTaxpayer" ADD CONSTRAINT "FranchiseTaxpayer_lastImportRunId_fkey" FOREIGN KEY ("lastImportRunId") REFERENCES "ImportRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;


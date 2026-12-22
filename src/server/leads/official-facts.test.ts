import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { permitKeyForLicense } from "@/server/import/comptroller/map";

import { getOfficialFacts } from "./official-facts";
import { madeUpKeys, withRollback } from "./test-helpers";

// Shared CI database: made-up keys under PREFIX only, and each test rolls back.
const PREFIX = "C1A-OF";

afterAll(async () => {
  await prisma.$disconnect();
});

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

describe("official facts for a licence", () => {
  it("returns the latest active month, server-formatted dollars, the entity and both as-of dates", () =>
    withRollback(async (tx) => {
      const licenseId = madeUpKeys(PREFIX).key;
      const permitNumber = permitKeyForLicense("MB", licenseId);
      const taxpayerNumber = "39990000001";
      await tx.mixedBeverageReceipt.createMany({
        data: [
          { permitNumber, taxpayerNumber, obligationMonth: day(2026, 9, 30), totalReceipts: "1.00" },
          { permitNumber, taxpayerNumber, obligationMonth: day(2026, 10, 31), totalReceipts: "12345678.9", liquorReceipts: "0.05" },
          { permitNumber, taxpayerNumber, obligationMonth: day(2026, 11, 30), totalReceipts: "7", removedFromSourceAt: new Date() },
        ],
      });
      await tx.franchiseTaxpayer.create({
        data: { taxpayerNumber: `${taxpayerNumber}`, organizationType: "CL", naicsCode: "722410", sosCharterDate: day(2019, 3, 4) },
      });
      await tx.importRun.create({
        data: { dataset: "comptroller_mixed_beverage", status: "succeeded", finishedAt: new Date(), sourceRowsUpdatedAt: day(2026, 12, 19) },
      });

      const facts = await getOfficialFacts(tx, { licenseType: "mb", licenseId });
      expect(facts?.receipt).toEqual({
        obligationMonth: day(2026, 10, 31),
        total: "$12,345,678.90",
        liquor: "$0.05",
        wine: null,
        beer: null,
        coverCharge: null,
      });
      expect(facts?.entity).toMatchObject({ organizationType: "CL", naicsCode: "722410", sosCharterDate: day(2019, 3, 4) });
      expect(facts?.receiptsAsOf).toEqual(day(2026, 12, 19));
    }));

  it("returns receipts without an entity when the filer has no franchise record", () =>
    withRollback(async (tx) => {
      const licenseId = madeUpKeys(PREFIX).key;
      await tx.mixedBeverageReceipt.create({
        data: { permitNumber: permitKeyForLicense("MB", licenseId), taxpayerNumber: null, obligationMonth: day(2026, 10, 31), totalReceipts: "10" },
      });
      const facts = await getOfficialFacts(tx, { licenseType: "MB", licenseId });
      expect(facts?.receipt.total).toBe("$10.00");
      expect(facts?.entity).toBeNull();
    }));

  it("returns null for a licence with no receipts, or only removed ones, or another type's permit", () =>
    withRollback(async (tx) => {
      const licenseId = madeUpKeys(PREFIX).key;
      expect(await getOfficialFacts(tx, { licenseType: "MB", licenseId })).toBeNull();
      await tx.mixedBeverageReceipt.create({
        data: { permitNumber: permitKeyForLicense("MB", licenseId), obligationMonth: day(2026, 10, 31), removedFromSourceAt: new Date() },
      });
      expect(await getOfficialFacts(tx, { licenseType: "MB", licenseId })).toBeNull();
      expect(await getOfficialFacts(tx, { licenseType: "BG", licenseId })).toBeNull();
    }));
});

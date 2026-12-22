import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

// Needs DATABASE_URL pointing at a migrated test database. Every key here is made up and unique
// to this run; each test deletes only the rows it created.
const permits: string[] = [];
const taxpayers: string[] = [];
const runs: string[] = [];

afterAll(async () => {
  await prisma.mixedBeverageReceipt.deleteMany({ where: { permitNumber: { in: permits } } });
  await prisma.franchiseTaxpayer.deleteMany({ where: { taxpayerNumber: { in: taxpayers } } });
  await prisma.importRun.deleteMany({ where: { id: { in: runs } } });
  await prisma.$disconnect();
});

function madeUpPermit(): string {
  const permit = `TEST-MB-${randomUUID()}`;
  permits.push(permit);
  return permit;
}

describe("Comptroller tables (C1a contract)", () => {
  it("keeps one receipt row per permit and month, with exact two-decimal amounts", async () => {
    const permitNumber = madeUpPermit();
    const obligationMonth = new Date(Date.UTC(2026, 9, 31));
    const row = await prisma.mixedBeverageReceipt.create({
      data: { permitNumber, obligationMonth, liquorReceipts: "1234.56", totalReceipts: "99999999.99" },
    });
    expect(row.totalReceipts?.toString()).toBe("99999999.99");
    expect(row.liquorReceipts?.toFixed(2)).toBe("1234.56");
    expect(row.removedFromSourceAt).toBeNull();
    expect(row.firstSeenAt).toBeInstanceOf(Date);
    await expect(
      prisma.mixedBeverageReceipt.create({ data: { permitNumber, obligationMonth } }),
    ).rejects.toThrow();

    const nextMonth = await prisma.mixedBeverageReceipt.create({
      data: { permitNumber, obligationMonth: new Date(Date.UTC(2026, 10, 30)) },
    });
    expect(nextMonth.taxpayerNumber).toBeNull();
    expect(await prisma.mixedBeverageReceipt.count({ where: { permitNumber } })).toBe(2);
  });

  it("keeps one franchise row per taxpayer number", async () => {
    const taxpayerNumber = `TEST-${randomUUID()}`;
    taxpayers.push(taxpayerNumber);
    await prisma.franchiseTaxpayer.create({
      data: { taxpayerNumber, organizationType: "CL", sosCharterDate: new Date(Date.UTC(2019, 2, 4)) },
    });
    await expect(prisma.franchiseTaxpayer.create({ data: { taxpayerNumber } })).rejects.toThrow();
    expect(await prisma.franchiseTaxpayer.count({ where: { taxpayerNumber } })).toBe(1);
  });

  it("a deleted ImportRun leaves its Comptroller rows with no run link", async () => {
    const run = await prisma.importRun.create({ data: { dataset: "comptroller_mixed_beverage" } });
    runs.push(run.id);
    const permitNumber = madeUpPermit();
    const row = await prisma.mixedBeverageReceipt.create({
      data: { permitNumber, obligationMonth: new Date(Date.UTC(2026, 9, 31)), lastImportRunId: run.id },
    });
    await prisma.importRun.delete({ where: { id: run.id } });
    const after = await prisma.mixedBeverageReceipt.findUniqueOrThrow({ where: { id: row.id } });
    expect(after.lastImportRunId).toBeNull();
  });
});

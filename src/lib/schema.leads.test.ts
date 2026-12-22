import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

// Needs DATABASE_URL pointing at a migrated test database. Every row here is made up.
afterAll(async () => {
  await prisma.$disconnect();
});

describe("lead tables keep one row per source key", () => {
  it("a second License with the same licenseId is rejected", async () => {
    const licenseId = `test-${randomUUID()}`;
    await prisma.license.create({
      data: { licenseId, licenseType: "MB", category: "bar", tradeName: "Made-Up Tavern" },
    });
    await expect(
      prisma.license.create({ data: { licenseId, licenseType: "MB", category: "bar" } }),
    ).rejects.toThrow();
    expect(await prisma.license.count({ where: { licenseId } })).toBe(1);
  });

  it("a second PendingApplication with the same applicationId is rejected", async () => {
    const applicationId = `test-${randomUUID()}`;
    await prisma.pendingApplication.create({
      data: { applicationId, licenseType: "BG", category: "bar", applicationStatus: "Received" },
    });
    await expect(
      prisma.pendingApplication.create({
        data: { applicationId, licenseType: "BG", category: "bar", applicationStatus: "In Review" },
      }),
    ).rejects.toThrow();
    expect(await prisma.pendingApplication.count({ where: { applicationId } })).toBe(1);
  });

  it("an ImportRun starts as running with zero counts", async () => {
    const run = await prisma.importRun.create({ data: { dataset: "tabc_licenses" } });
    expect(run).toMatchObject({ status: "running", rowsFetched: 0, rowsInserted: 0, rowsRemoved: 0 });
  });
});

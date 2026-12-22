import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { backHref, getLicense, getPendingApplication } from "./detail";
import { deleteByPrefix, madeUpKeys, withRollback } from "./test-helpers";

// Shared CI database: made-up rows under PREFIX only, each test rolled back.
const PREFIX = "T3-DET";

afterAll(async () => {
  await deleteByPrefix(PREFIX);
  await prisma.$disconnect();
});

describe("detail lookups", () => {
  it("return a licence that is still in the source, and null once it is removed or unknown", () =>
    withRollback(async (tx) => {
      const kept = await tx.license.create({
        data: { licenseId: madeUpKeys(PREFIX).key, licenseType: "BB", category: "distributor", tradeName: "Made-Up Wholesale" },
      });
      const removed = await tx.license.create({
        data: {
          licenseId: madeUpKeys(PREFIX).key,
          licenseType: "MB",
          category: "bar",
          removedFromSourceAt: new Date("2026-12-20T12:00:00Z"),
        },
      });
      expect((await getLicense(tx, kept.id))?.tradeName).toBe("Made-Up Wholesale");
      expect(await getLicense(tx, removed.id)).toBeNull();
      expect(await getLicense(tx, "no-such-id")).toBeNull();
      expect(await getLicense(tx, "x".repeat(65))).toBeNull();
    }));

  it("return a pending application that is still in the source, and null once it is removed", () =>
    withRollback(async (tx) => {
      const base = { licenseType: "MB", category: "bar" as const, applicationStatus: "Received" };
      const kept = await tx.pendingApplication.create({
        data: { ...base, applicationId: madeUpKeys(PREFIX).key, tradeName: "Made-Up Lounge" },
      });
      const removed = await tx.pendingApplication.create({
        data: { ...base, applicationId: madeUpKeys(PREFIX).key, removedFromSourceAt: new Date() },
      });
      expect((await getPendingApplication(tx, kept.id))?.tradeName).toBe("Made-Up Lounge");
      expect(await getPendingApplication(tx, removed.id)).toBeNull();
    }));

  it("never read bookkeeping columns", () =>
    withRollback(async (tx) => {
      const row = await tx.license.create({
        data: { licenseId: madeUpKeys(PREFIX).key, licenseType: "BB", category: "distributor" },
      });
      const detail = await getLicense(tx, row.id);
      expect(detail).not.toHaveProperty("lastImportRunId");
      expect(detail).not.toHaveProperty("removedFromSourceAt");
    }));
});

describe("back to results", () => {
  it("keeps a list URL on this site, with its filters", () => {
    expect(backHref("/search?zip5=77002&city=Spring", "/search")).toBe("/search?zip5=77002&city=Spring");
    expect(backHref("/?county=statewide", "/search")).toBe("/?county=statewide");
    expect(backHref("/pending?county=Brazos", "/pending")).toBe("/pending?county=Brazos");
  });

  it("falls back for anything else: other sites, other pages, or nothing", () => {
    expect(backHref("https://example.com/search", "/search")).toBe("/search");
    expect(backHref("//example.com/search", "/search")).toBe("/search");
    expect(backHref("/admin/users", "/search")).toBe("/search");
    expect(backHref(undefined, "/pending")).toBe("/pending");
  });
});

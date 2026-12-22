import { afterAll, describe, expect, it } from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

import { searchPending } from "./pending";
import { parseLeadSearch, type RawSearchParams } from "./search-params";
import { day, deleteByPrefix, madeUpKeys, withRollback } from "./test-helpers";

// Shared CI database: made-up rows under PREFIX only, found by a unique name token, rolled back.
const PREFIX = "T3-PEN";

afterAll(async () => {
  await deleteByPrefix(PREFIX);
  await prisma.$disconnect();
});

function setup(tx: Prisma.TransactionClient) {
  const { token } = madeUpKeys(PREFIX);
  async function application(label: string, data: Partial<Prisma.PendingApplicationCreateInput> = {}) {
    return tx.pendingApplication.create({
      data: {
        applicationId: madeUpKeys(PREFIX).key,
        licenseType: "MB",
        category: "bar",
        applicationStatus: "Received",
        tradeName: `${token} ${label}`,
        owner: "Example Applicant LLC",
        city: "Houston",
        zip5: "77002",
        county: "Harris",
        submissionDate: day("2026-12-10"),
        ...data,
      },
    });
  }
  async function labels(raw: RawSearchParams = {}) {
    const parsed = parseLeadSearch({ name: token, ...raw });
    if (!parsed.ok) throw new Error(`invalid test search: ${JSON.stringify(parsed.errors)}`);
    const result = await searchPending(tx, parsed.search);
    return result.rows.map((r) => r.tradeName?.replace(`${token} `, ""));
  }
  return { token, application, labels };
}

describe("pending applications", () => {
  it("have no window: an old application is still listed", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.application("last-year", { submissionDate: day("2025-06-01") });
      expect(await t.labels()).toEqual(["last-year"]);
    }));

  it("distributors first, then newest submission, then no date", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.application("bar-no-date", { submissionDate: null });
      await t.application("bar-newest", { submissionDate: day("2026-12-19") });
      await t.application("dist-older", { category: "distributor", submissionDate: day("2026-12-01") });
      await t.application("bar-older", { submissionDate: day("2026-12-02") });
      expect(await t.labels()).toEqual(["dist-older", "bar-newest", "bar-older", "bar-no-date"]);
    }));

  it("filter by county scope, one county, category, ZIP, city and owner name", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.application("harris-bar");
      await t.application("brazos-store", {
        county: "Brazos",
        category: "package_store",
        city: "College Station",
        zip5: "77840",
      });
      const owned = await t.application("owned", { owner: `${t.token}-Applicant Holdings` });
      expect(await t.labels()).toEqual(["harris-bar", "owned"]);
      expect((await t.labels({ county: "statewide" })).sort()).toEqual(["brazos-store", "harris-bar", "owned"]);
      expect(await t.labels({ county: "BRAZOS" })).toEqual(["brazos-store"]);
      expect(await t.labels({ county: "statewide", categories: "package_store" })).toEqual(["brazos-store"]);
      expect(await t.labels({ county: "statewide", zip5: "77840" })).toEqual(["brazos-store"]);
      expect(await t.labels({ county: "statewide", city: "college" })).toEqual(["brazos-store"]);
      const parsed = parseLeadSearch({ name: `${t.token}-applicant` });
      if (!parsed.ok) throw new Error("invalid test search");
      expect((await searchPending(tx, parsed.search)).rows.map((r) => r.id)).toEqual([owned.id]);
    }));

  it("rows removed from the source never appear", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.application("kept");
      await t.application("removed", { removedFromSourceAt: new Date("2026-12-20T12:00:00Z") });
      expect(await t.labels({ county: "statewide" })).toEqual(["kept"]);
    }));
});

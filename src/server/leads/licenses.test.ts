import { afterAll, describe, expect, it } from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

import { PAGE_SIZE } from "./filters";
import { searchLicenses } from "./licenses";
import { parseLeadSearch, type ListSearch, type RawSearchParams } from "./search-params";
import { day, deleteByPrefix, madeUpKeys, withRollback } from "./test-helpers";

// Shared CI database: every row here is made up, keyed under PREFIX, and each test only looks at
// its own rows (found by a unique name token). Each test is rolled back; afterAll is a backstop.
const PREFIX = "T3-LIC";
// Dec 21 2026, noon in Texas. The 30-day window runs Nov 21 to Dec 21.
const NOW = new Date("2026-12-21T18:00:00Z");

afterAll(async () => {
  await deleteByPrefix(PREFIX);
  await prisma.$disconnect();
});

type Tx = Prisma.TransactionClient;

function setup(tx: Tx) {
  const { token } = madeUpKeys(PREFIX);
  let n = 0;
  async function license(label: string, data: Partial<Prisma.LicenseCreateInput> = {}) {
    n += 1;
    const row = await tx.license.create({
      data: {
        licenseId: madeUpKeys(PREFIX).key,
        licenseType: "MB",
        category: "bar",
        tradeName: `${token} ${label}`,
        owner: `Example Owner ${n} LLC`,
        city: "Houston",
        zip: "77002-0000",
        zip5: "77002",
        county: "Harris",
        originalIssueDate: day("2026-12-10"),
        ...data,
      },
    });
    return row;
  }
  async function search(raw: RawSearchParams = {}, now = NOW) {
    const parsed = parseLeadSearch({ name: token, ...raw });
    if (!parsed.ok) throw new Error(`invalid test search: ${JSON.stringify(parsed.errors)}`);
    return searchLicenses(tx, parsed.search, now);
  }
  async function labels(raw: RawSearchParams = {}, now = NOW) {
    const result = await search(raw, now);
    return result.rows.map((r) => r.tradeName?.replace(`${token} `, ""));
  }
  return { token, license, search, labels };
}

describe("new licences: the window", () => {
  it("includes the window's first day and today, and excludes the day before and tomorrow", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("first-day", { originalIssueDate: day("2026-11-21") });
      await t.license("day-before", { originalIssueDate: day("2026-11-20") });
      await t.license("today", { originalIssueDate: day("2026-12-21") });
      await t.license("tomorrow", { originalIssueDate: day("2026-12-22") });
      await t.license("no-date", { originalIssueDate: null });
      expect((await t.labels()).sort()).toEqual(["first-day", "today"]);
    }));

  it("moves at midnight in Texas, not at midnight UTC", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("nov-21", { originalIssueDate: day("2026-11-21") });
      // 23:59 on Dec 21 in Texas is already Dec 22 in UTC.
      expect(await t.labels({}, new Date("2026-12-22T05:59:00Z"))).toEqual(["nov-21"]);
      expect(await t.labels({}, new Date("2026-12-22T06:00:00Z"))).toEqual([]);
    }));

  it("a 7-day window narrows the list", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("dec-14", { originalIssueDate: day("2026-12-14") });
      await t.license("dec-13", { originalIssueDate: day("2026-12-13") });
      expect(await t.labels({ windowDays: "7" })).toEqual(["dec-14"]);
    }));
});

describe("new licences: filters", () => {
  it("focus scope means Harris and Montgomery, in any letter case", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("harris", { county: "Harris" });
      await t.license("montgomery-upper", { county: "MONTGOMERY", originalIssueDate: day("2026-12-09") });
      await t.license("brazos", { county: "Brazos" });
      await t.license("no-county", { county: null });
      expect(await t.labels()).toEqual(["harris", "montgomery-upper"]);
    }));

  it("statewide adds every county, including rows with no county", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("harris", { county: "Harris" });
      await t.license("brazos", { county: "Brazos" });
      await t.license("no-county", { county: null });
      expect((await t.labels({ county: "statewide" })).sort()).toEqual(["brazos", "harris", "no-county"]);
    }));

  it("one county by name, in any letter case", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("brazos", { county: "Brazos" });
      await t.license("harris", { county: "Harris" });
      expect(await t.labels({ county: "brazos" })).toEqual(["brazos"]);
    }));

  it("one category, or a set of categories", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("bar", { category: "bar" });
      await t.license("store", { category: "package_store", originalIssueDate: day("2026-12-09") });
      await t.license("restaurant", { category: "restaurant", originalIssueDate: day("2026-12-08") });
      expect(await t.labels({ categories: "package_store" })).toEqual(["store"]);
      expect(await t.labels({ categories: ["bar", "restaurant"] })).toEqual(["bar", "restaurant"]);
    }));

  it("ZIP matches the 5-digit ZIP exactly", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("77002", { zip5: "77002" });
      await t.license("77008", { zip5: "77008" });
      expect(await t.labels({ zip5: "77008" })).toEqual(["77008"]);
    }));

  it("city matches part of the name, in any letter case", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("woodlands", { city: "The Woodlands", county: "Montgomery" });
      await t.license("conroe", { city: "Conroe", county: "Montgomery" });
      expect(await t.labels({ city: "WOODLANDS" })).toEqual(["woodlands"]);
    }));

  it("name matches part of the trade name or the owner, in any letter case", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      const owner = `${t.token}-Owner Holdings LLC`;
      const row = await tx.license.create({
        data: {
          licenseId: madeUpKeys(PREFIX).key,
          licenseType: "BB",
          category: "distributor",
          tradeName: "Made-Up Beverage Co",
          owner,
          county: "Harris",
          originalIssueDate: day("2026-12-10"),
        },
      });
      await t.license("other");
      const byOwner = await searchLicenses(tx, { ...base(), name: `${t.token.toUpperCase()}-OWNER` }, NOW);
      expect(byOwner.rows.map((r) => r.id)).toEqual([row.id]);
    }));

  it("% and _ in the search text are literal characters, not wildcards", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("percent", { city: "100% Town" });
      await t.license("plain", { city: "100 Town" });
      expect(await t.labels({ city: "%" })).toEqual(["percent"]);
      const under = await t.license("under_score");
      await t.license("underXscore");
      const byName = await searchLicenses(tx, { ...base(), name: `${t.token} under_` }, NOW);
      expect(byName.rows.map((r) => r.id)).toEqual([under.id]);
      const slash = await t.license("back\\slash");
      await t.license("backslash");
      const bySlash = await searchLicenses(tx, { ...base(), name: `${t.token} back\\` }, NOW);
      expect(bySlash.rows.map((r) => r.id)).toEqual([slash.id]);
    }));

  it("rows removed from the source never appear", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("kept");
      await t.license("removed", { removedFromSourceAt: new Date("2026-12-20T12:00:00Z") });
      expect(await t.labels({ county: "statewide" })).toEqual(["kept"]);
    }));
});

describe("new licences: order and paging", () => {
  it("distributors first, then newest", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("bar-newest", { category: "bar", originalIssueDate: day("2026-12-20") });
      await t.license("dist-older", { category: "distributor", originalIssueDate: day("2026-12-01") });
      await t.license("dist-newer", { category: "distributor", originalIssueDate: day("2026-12-05") });
      await t.license("store-older", { category: "package_store", originalIssueDate: day("2026-11-30") });
      expect(await t.labels()).toEqual(["dist-newer", "dist-older", "bar-newest", "store-older"]);
    }));

  it("statewide: distributors first, then Harris and Montgomery, then newest", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      await t.license("bar-brazos-newest", { county: "Brazos", originalIssueDate: day("2026-12-20") });
      await t.license("bar-harris", { county: "Harris", originalIssueDate: day("2026-12-01") });
      await t.license("bar-no-county", { county: null, originalIssueDate: day("2026-11-25") });
      await t.license("dist-brazos-newest", {
        category: "distributor",
        county: "Brazos",
        originalIssueDate: day("2026-12-19"),
      });
      await t.license("dist-montgomery", {
        category: "distributor",
        county: "Montgomery",
        originalIssueDate: day("2026-12-02"),
      });
      expect(await t.labels({ county: "statewide" })).toEqual([
        "dist-montgomery",
        "dist-brazos-newest",
        "bar-harris",
        "bar-brazos-newest",
        "bar-no-county",
      ]);
    }));

  it("pages run across the groups with no row twice and none missed", () =>
    withRollback(async (tx) => {
      const t = setup(tx);
      const distributors = 70;
      const others = 45;
      const rows = [
        ...Array.from({ length: distributors }, (_, i) => ({ category: "distributor" as const, i })),
        ...Array.from({ length: others }, (_, i) => ({ category: "bar" as const, i })),
      ];
      await tx.license.createMany({
        data: rows.map((r) => ({
          licenseId: madeUpKeys(PREFIX).key,
          licenseType: r.category === "distributor" ? "BB" : "MB",
          category: r.category,
          tradeName: `${t.token} ${r.category}-${r.i}`,
          county: "Harris",
          originalIssueDate: day(`2026-12-${String(1 + (r.i % 20)).padStart(2, "0")}`),
        })),
      });
      const pages = await Promise.all([1, 2, 3].map((page) => t.search({ page: String(page) })));
      expect(pages.map((p) => p.rows.length)).toEqual([PAGE_SIZE, PAGE_SIZE, distributors + others - 2 * PAGE_SIZE]);
      expect(pages[0].total).toBe(distributors + others);
      expect(pages[0].pageCount).toBe(3);
      const all = pages.flatMap((p) => p.rows);
      expect(new Set(all.map((r) => r.id)).size).toBe(distributors + others);
      // The page 2 boundary falls inside the distributors; page 3 starts with the rest.
      expect(all.slice(0, distributors).every((r) => r.category === "distributor")).toBe(true);
      expect(all.slice(distributors).every((r) => r.category === "bar")).toBe(true);
      const dates = all.slice(0, distributors).map((r) => r.originalIssueDate!.getTime());
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
    }));
});

describe("the rollback helper", () => {
  it("commits nothing, even when the test inside fails", async () => {
    const { key } = madeUpKeys(PREFIX);
    await expect(
      withRollback(async (tx) => {
        await tx.license.create({ data: { licenseId: key, licenseType: "MB", category: "bar" } });
        throw new Error("a failing assertion");
      }),
    ).rejects.toThrow("a failing assertion");
    await withRollback(async (tx) => {
      await tx.license.create({ data: { licenseId: `${key}-2`, licenseType: "MB", category: "bar" } });
    });
    expect(await prisma.license.count({ where: { licenseId: { startsWith: key } } })).toBe(0);
  });
});

function base(): ListSearch {
  return { county: "focus", windowDays: 30, page: 1 };
}

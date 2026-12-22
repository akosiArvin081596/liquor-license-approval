import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { seedLicenses } from "../../../prisma/seed/licenses";
import { safeErrorMessage } from "./errors";
import { runImport } from "./run";
import { createSodaClient } from "./soda";
import { licenseRow, pendingRow, sodaDay, type RawRow } from "./test-fixtures";

// Needs DATABASE_URL pointing at a migrated test database. Every row is made up.
// DB test pattern (the lead, 2026-12-22): this is the only file that clears tables.
// It clears only the three lead tables, never AuditLog or the auth tables, and
// always restores the made-up seed in afterAll, even after a failed test.

async function clearLeadTables() {
  await prisma.license.deleteMany();
  await prisma.pendingApplication.deleteMany();
  await prisma.importRun.deleteMany();
}

beforeEach(clearLeadTables);

afterAll(async () => {
  try {
    await clearLeadTables();
    await seedLicenses(prisma);
  } finally {
    await prisma.$disconnect();
  }
});

type Source = {
  rows: RawRow[];
  /** One value per metadata read; the last repeats. */
  rowsUpdatedAt?: number[];
  count?: number;
  failOffset?: number;
};

const PAGE_SIZE = 3;

function sodaFor(source: Source) {
  const stamps = [...(source.rowsUpdatedAt ?? [1_798_000_000])];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith("/api/views/")) {
      const stamp = stamps.length > 1 ? stamps.shift() : stamps[0];
      return Response.json({ rowsUpdatedAt: stamp });
    }
    if (url.searchParams.get("$select") === "count(*)") {
      return Response.json([{ count: String(source.count ?? source.rows.length) }]);
    }
    const offset = Number(url.searchParams.get("$offset"));
    const limit = Number(url.searchParams.get("$limit"));
    if (offset === source.failOffset) return new Response("{}", { status: 500 });
    return Response.json(source.rows.slice(offset, offset + limit));
  }) as typeof fetch;
  return createSodaClient({ fetch: fetchImpl, sleep: async () => {}, random: () => 0 });
}

function importLicenses(source: Source, allowMassRemoval = false) {
  return runImport("licenses", { prisma, soda: sodaFor(source), pageSize: PAGE_SIZE, allowMassRemoval });
}

function licenseRows(count: number, overrides: (n: number) => RawRow = () => ({})): RawRow[] {
  return Array.from({ length: count }, (_, i) => licenseRow(i + 1, overrides(i + 1)));
}

async function snapshot() {
  const licenses = await prisma.license.findMany({ orderBy: { licenseId: "asc" } });
  const pending = await prisma.pendingApplication.findMany({ orderBy: { applicationId: "asc" } });
  return JSON.stringify({ licenses, pending });
}

async function updatedAtByKey() {
  const rows = await prisma.license.findMany({ select: { licenseId: true, updatedAt: true } });
  return new Map(rows.map((r) => [r.licenseId, r.updatedAt.getTime()]));
}

describe("TABC import", () => {
  it("a first import inserts every row, maps categories and records the run", async () => {
    const rows = licenseRows(7, (n) => (n === 1 ? { license_type: "W", tier: "Distribution" } : n === 2 ? { fb: "1" } : {}));
    const summary = await importLicenses({ rows, rowsUpdatedAt: [1_798_000_000] });

    expect(summary).toMatchObject({ status: "succeeded", rowsFetched: 7, error: null });
    expect(summary.counts).toEqual({ rowsInserted: 7, rowsUpdated: 0, rowsUnchanged: 0, rowsRemoved: 0 });
    const run = await prisma.importRun.findUniqueOrThrow({ where: { id: summary.runId } });
    expect(run).toMatchObject({ dataset: "tabc_licenses", status: "succeeded", rowsFetched: 7, rowsInserted: 7 });
    expect(run.sourceRowsUpdatedAt).toEqual(new Date(1_798_000_000_000));
    expect(run.finishedAt).not.toBeNull();

    const byId = new Map((await prisma.license.findMany()).map((l) => [l.licenseId, l]));
    expect(byId.get("900001")?.category).toBe("distributor");
    expect(byId.get("900002")?.category).toBe("restaurant");
    expect(byId.get("900003")).toMatchObject({ category: "bar", zip5: "77001", lastImportRunId: run.id });
  });

  it("new vs renewal: only rows first issued in the window are new", async () => {
    const rows = [
      licenseRow(1, { original_issue_date: sodaDay(10), current_issued_date: sodaDay(10) }),
      // A renewal: first issued long ago, renewed last week.
      licenseRow(2, { original_issue_date: sodaDay(900), current_issued_date: sodaDay(7) }),
    ];
    expect((await importLicenses({ rows })).status).toBe("succeeded");

    const since = new Date(Date.now() - 30 * 86_400_000);
    const recent = await prisma.license.findMany({
      where: { originalIssueDate: { gte: since }, removedFromSourceAt: null },
      select: { licenseId: true },
    });
    expect(recent.map((r) => r.licenseId)).toEqual(["900001"]);
  });

  it("a re-run on the same source writes nothing", async () => {
    const rows = licenseRows(7);
    await importLicenses({ rows });
    const before = await updatedAtByKey();

    const summary = await importLicenses({ rows });
    expect(summary.counts).toEqual({ rowsInserted: 0, rowsUpdated: 0, rowsUnchanged: 7, rowsRemoved: 0 });
    expect(await updatedAtByKey()).toEqual(before);
  });

  it("a changed field updates only that row", async () => {
    await importLicenses({ rows: licenseRows(5) });
    const before = await updatedAtByKey();

    const summary = await importLicenses({ rows: licenseRows(5, (n) => (n === 3 ? { license_status: "Suspended" } : {})) });
    expect(summary.counts).toMatchObject({ rowsUpdated: 1, rowsUnchanged: 4 });
    const after = await updatedAtByKey();
    for (const [key, time] of before) {
      if (key === "900003") expect(after.get(key)).toBeGreaterThan(time);
      else expect(after.get(key)).toBe(time);
    }
    expect((await prisma.license.findUniqueOrThrow({ where: { licenseId: "900003" } })).licenseStatus).toBe("Suspended");
  });

  it("a row missing from a complete fetch is marked removed, and cleared when it returns", async () => {
    const all = licenseRows(10);
    await importLicenses({ rows: all });

    const gone = await importLicenses({ rows: all.filter((r) => r.license_id !== "900004") });
    expect(gone.counts).toMatchObject({ rowsRemoved: 1, rowsUnchanged: 9 });
    const removed = await prisma.license.findUniqueOrThrow({ where: { licenseId: "900004" } });
    expect(removed.removedFromSourceAt).not.toBeNull();
    expect(removed.lastImportRunId).toBe(gone.runId);

    // Still missing: already removed, so not counted or rewritten again.
    const still = await importLicenses({ rows: all.filter((r) => r.license_id !== "900004") });
    expect(still.counts).toMatchObject({ rowsRemoved: 0, rowsUnchanged: 9 });

    const back = await importLicenses({ rows: all });
    expect(back.counts).toMatchObject({ rowsUpdated: 1, rowsRemoved: 0, rowsUnchanged: 9 });
    expect((await prisma.license.findUniqueOrThrow({ where: { licenseId: "900004" } })).removedFromSourceAt).toBeNull();
  });

  it("a failed page leaves the data untouched and the run failed, with no row data in the error", async () => {
    await importLicenses({ rows: licenseRows(7) });
    const before = await snapshot();

    const changed = licenseRows(7, () => ({ license_status: "Changed" }));
    const summary = await importLicenses({ rows: changed, failOffset: PAGE_SIZE });

    expect(summary.status).toBe("failed");
    expect(summary.error).toBe("SODA page at offset 3 failed after 4 attempts (last: HTTP 500)");
    expect(await snapshot()).toBe(before);
    const run = await prisma.importRun.findUniqueOrThrow({ where: { id: summary.runId } });
    expect(run).toMatchObject({ status: "failed", rowsFetched: PAGE_SIZE, rowsInserted: 0 });
    expect(run.finishedAt).not.toBeNull();
    expect(run.error).not.toMatch(/Example Owner|Sample Trade|Placeholder/);
  });

  it("a count mismatch or a source update during the fetch fails without writing", async () => {
    const rows = licenseRows(5);
    const short = await importLicenses({ rows, count: 6 });
    expect(short).toMatchObject({ status: "failed" });
    expect(short.error).toContain("fetched 5 rows but the source reports 6");

    const moved = await importLicenses({ rows, rowsUpdatedAt: [1_798_000_000, 1_798_000_600] });
    expect(moved.error).toBe("the source was updated during the fetch");
    expect(await prisma.license.count()).toBe(0);
  });

  it("an empty source fails", async () => {
    const summary = await importLicenses({ rows: [] });
    expect(summary.error).toBe("the source reports 0 rows");
  });

  it("duplicate keys in the source fail the run", async () => {
    const rows = [...licenseRows(3), licenseRow(2)];
    const summary = await importLicenses({ rows });
    expect(summary.error).toBe("1 duplicate license_id values in the source");
    expect(await prisma.license.count()).toBe(0);
  });

  it("an invalid row fails the run, naming fields but no values", async () => {
    const rows = licenseRows(4, (n) => (n === 2 ? { fb: "Y" } : n === 3 ? { original_issue_date: "2026-02-30T00:00:00.000" } : {}));
    const summary = await importLicenses({ rows });
    expect(summary.error).toBe("2 rows failed validation (fields: date, fb)");
    expect(await prisma.license.count()).toBe(0);
  });

  it("a second run of the same dataset fails on the lock", async () => {
    await prisma.$transaction(
      async (tx) => {
        const [held] = await tx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtext(${"tabc_import:tabc_licenses"})) AS locked`;
        expect(held.locked).toBe(true);
        const summary = await importLicenses({ rows: licenseRows(3) });
        expect(summary.error).toBe("another import of this dataset is running");
      },
      { timeout: 30_000 },
    );
    expect(await prisma.license.count()).toBe(0);
  });

  it("a mass removal fails unless allowed", async () => {
    const all = licenseRows(20);
    await importLicenses({ rows: all });
    const fewer = all.slice(0, 17); // 3 of 20 = 15%, over the 10% limit for licences

    const refused = await importLicenses({ rows: fewer });
    expect(refused.error).toContain("run would mark 3 of 20 active rows removed, over the 10% limit");
    expect(await prisma.license.count({ where: { removedFromSourceAt: { not: null } } })).toBe(0);

    const allowed = await importLicenses({ rows: fewer }, true);
    expect(allowed.counts).toMatchObject({ rowsRemoved: 3 });
  });

  it("imports pending applications, with the 50% removal limit", async () => {
    const rows = Array.from({ length: 4 }, (_, i) => pendingRow(i + 1, i === 3 ? { license_type: "FB" } : {}));
    const soda = (r: RawRow[]) => sodaFor({ rows: r });
    const first = await runImport("pending", { prisma, soda: soda(rows), pageSize: PAGE_SIZE });
    expect(first.counts).toMatchObject({ rowsInserted: 4 });
    const fb = await prisma.pendingApplication.findUniqueOrThrow({ where: { applicationId: "800004" } });
    expect(fb.category).toBe("other");

    const half = await runImport("pending", { prisma, soda: soda(rows.slice(0, 2)), pageSize: PAGE_SIZE });
    expect(half.counts).toMatchObject({ rowsRemoved: 2 });
  });

  it("a database error is recorded by its code only", () => {
    const err = Object.assign(new Error("Unique constraint failed on value Example Owner 1"), { code: "P2002" });
    expect(safeErrorMessage(err)).toBe("database error P2002");
    expect(safeErrorMessage(new TypeError("owner Example Owner 1"))).toBe("unexpected TypeError");
  });
});

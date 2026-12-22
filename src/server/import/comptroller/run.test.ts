import { randomInt } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { createSodaClient } from "../soda";
import { runComptrollerImport, TAXPAYER_BATCH, type ComptrollerSummary } from "./run";

// Needs DATABASE_URL pointing at a migrated test database. Every row is made up.
// Test-database rule (the lead): this file creates its own licences with unique made-up keys and
// deletes only those, its own runs, and the rows of the two C1a tables, which no other test uses.

type Raw = Record<string, unknown>;

const licenceIds: string[] = [];
const runIds: string[] = [];

async function clearC1aTables() {
  await prisma.mixedBeverageReceipt.deleteMany();
  await prisma.franchiseTaxpayer.deleteMany();
}

beforeEach(clearC1aTables);

afterAll(async () => {
  try {
    await clearC1aTables();
    await prisma.license.deleteMany({ where: { licenseId: { in: licenceIds } } });
    await prisma.importRun.deleteMany({ where: { id: { in: runIds } } });
  } finally {
    await prisma.$disconnect();
  }
});

/** A made-up MB licence with a random 9-digit id; returns its permit number. */
async function licence(removed = false): Promise<string> {
  const licenseId = String(randomInt(700_000_000, 799_999_999));
  licenceIds.push(licenseId);
  await prisma.license.create({
    data: {
      licenseId,
      licenseType: "MB",
      category: "bar",
      tradeName: "Sample Comptroller Test Co",
      removedFromSourceAt: removed ? new Date() : null,
    },
  });
  return `MB${licenseId}`;
}

const month = (day: string) => `${day}T00:00:00.000`;

function receipt(permit: string, day: string, taxpayer: string, total = "1000"): Raw {
  return {
    tabc_permit_number: permit,
    taxpayer_number: taxpayer,
    obligation_end_date_yyyymmdd: month(day),
    liquor_receipts: total,
    total_receipts: total,
  };
}

type Source = {
  receipts?: Raw[];
  franchise?: Raw[];
  newest?: string;
  count?: number;
  rowsUpdatedAt?: number[];
  failOffset?: number;
};

type Seen = { where: string[]; urls: URL[] };

function sodaFor(source: Source, seen: Seen = { where: [], urls: [] }) {
  const stamps = [...(source.rowsUpdatedAt ?? [1_798_000_000])];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    seen.urls.push(url);
    if (url.pathname.startsWith("/api/views/")) {
      return Response.json({ rowsUpdatedAt: stamps.length > 1 ? stamps.shift() : stamps[0] });
    }
    const select = url.searchParams.get("$select") ?? "";
    const where = url.searchParams.get("$where") ?? "";
    if (where) seen.where.push(where);
    if (url.pathname.includes("naix-2893")) {
      if (select.startsWith("max(")) return Response.json([{ max_value: month(source.newest ?? "2026-11-30") }]);
      const rows = source.receipts ?? [];
      if (select === "count(*)") return Response.json([{ count: String(source.count ?? rows.length) }]);
      const offset = Number(url.searchParams.get("$offset"));
      if (offset === source.failOffset) return new Response("{}", { status: 500 });
      return Response.json(rows.slice(offset, offset + Number(url.searchParams.get("$limit"))));
    }
    const wanted = new Set(where.match(/'(\d+)'/g)?.map((s) => s.slice(1, -1)) ?? []);
    return Response.json((source.franchise ?? []).filter((r) => wanted.has(String(r.taxpayer_number))));
  }) as typeof fetch;
  return createSodaClient({ fetch: fetchImpl, sleep: async () => {}, random: () => 0 });
}

async function run(name: "mixed_beverage" | "franchise", source: Source, seen?: Seen, allowMassRemoval = false) {
  const summary: ComptrollerSummary = await runComptrollerImport(name, {
    prisma,
    soda: sodaFor(source, seen),
    pageSize: 2,
    allowMassRemoval,
  });
  runIds.push(summary.runId);
  return summary;
}

const activeReceipts = () =>
  prisma.mixedBeverageReceipt.findMany({ where: { removedFromSourceAt: null }, orderBy: [{ permitNumber: "asc" }, { obligationMonth: "asc" }] });

describe("mixed-beverage receipts import", () => {
  it("keeps only permits of active licences, in the window, without an individual's taxpayer number", async () => {
    const [a, b, gone] = [await licence(), await licence(), await licence(true)];
    const seen: Seen = { where: [], urls: [] };
    const summary = await run(
      "mixed_beverage",
      {
        receipts: [
          receipt(a, "2026-10-31", "32000000001"),
          receipt(a, "2026-11-30", "32000000001", "1500.5"),
          receipt(b, "2026-10-31", "12000000009"),
          receipt(gone, "2026-10-31", "32000000002"),
          receipt("MB000000001", "2026-10-31", "32000000003"),
        ],
      },
      seen,
    );

    expect(summary).toMatchObject({ status: "succeeded", rowsFetched: 5, counts: { rowsInserted: 3, rowsRemoved: 0 } });
    expect(seen.where[0]).toBe("obligation_end_date_yyyymmdd > '2026-08-31T00:00:00'");
    const rows = await activeReceipts();
    expect(rows.map((r) => [r.permitNumber, r.taxpayerNumber, r.totalReceipts?.toFixed(2)])).toEqual(
      [
        [a, "32000000001", "1000.00"],
        [a, "32000000001", "1500.50"],
        [b, null, "1000.00"],
      ].sort((x, y) => String(x[0]).localeCompare(String(y[0]))),
    );
    const runRow = await prisma.importRun.findUniqueOrThrow({ where: { id: summary.runId } });
    expect(runRow).toMatchObject({ dataset: "comptroller_mixed_beverage", status: "succeeded" });
  });

  it("writes nothing on a re-run of the same source", async () => {
    const a = await licence();
    const source = { receipts: [receipt(a, "2026-10-31", "32000000001", "12.3")] };
    await run("mixed_beverage", source);
    const before = await activeReceipts();
    const again = await run("mixed_beverage", source);
    expect(again.counts).toEqual({ rowsInserted: 0, rowsUpdated: 0, rowsUnchanged: 1, rowsRemoved: 0 });
    expect((await activeReceipts()).map((r) => r.updatedAt.getTime())).toEqual(before.map((r) => r.updatedAt.getTime()));
  });

  it("marks a month that leaves the window removed, keeps the row, and restores it if it returns", async () => {
    const a = await licence();
    const old = receipt(a, "2026-09-30", "32000000001");
    const rest = [receipt(a, "2026-10-31", "32000000001"), receipt(a, "2026-11-30", "32000000001")];
    await run("mixed_beverage", { receipts: [old, ...rest] });
    const later = await run("mixed_beverage", { receipts: rest, newest: "2026-12-31" });
    expect(later.counts?.rowsRemoved).toBe(1);
    expect(await prisma.mixedBeverageReceipt.count({ where: { permitNumber: a } })).toBe(3);
    expect((await activeReceipts()).length).toBe(2);

    const back = await run("mixed_beverage", { receipts: [old, ...rest] });
    expect(back.counts).toMatchObject({ rowsUpdated: 1, rowsRemoved: 0 });
    expect((await activeReceipts()).length).toBe(3);
  });

  it("a failed page leaves the table untouched and records a failed run with no numbers in it", async () => {
    const a = await licence();
    const first = [receipt(a, "2026-10-31", "32000000001")];
    await run("mixed_beverage", { receipts: first });
    const before = JSON.stringify(await activeReceipts());

    const rows = [receipt(a, "2026-10-31", "32000000001", "9"), receipt(a, "2026-11-30", "32000000001"), receipt(a, "2026-08-31", "32000000001")];
    const failed = await run("mixed_beverage", { receipts: rows, failOffset: 2 });
    expect(failed.status).toBe("failed");
    expect(failed.error).toContain("HTTP 500");
    expect(failed.error).not.toMatch(/\d{9}/);
    expect(JSON.stringify(await activeReceipts())).toBe(before);
    expect(await prisma.importRun.findUniqueOrThrow({ where: { id: failed.runId } })).toMatchObject({ status: "failed" });
  });

  it("fails on a count mismatch or a source refresh during the fetch, writing nothing", async () => {
    const a = await licence();
    const receipts = [receipt(a, "2026-10-31", "32000000001")];
    expect((await run("mixed_beverage", { receipts, count: 2 })).error).toContain("source reports 2");
    expect((await run("mixed_beverage", { receipts, rowsUpdatedAt: [1_798_000_000, 1_798_000_100] })).error).toBe(
      "the source was updated during the fetch",
    );
    expect(await prisma.mixedBeverageReceipt.count()).toBe(0);
  });

  it("fails on a repeated permit and month", async () => {
    const a = await licence();
    const row = receipt(a, "2026-10-31", "32000000001");
    expect((await run("mixed_beverage", { receipts: [row, row] })).error).toContain("1 duplicate");
  });

  it("refuses to mark more than half the rows removed unless told to", async () => {
    const permits = [await licence(), await licence(), await licence()];
    await run("mixed_beverage", { receipts: permits.map((p) => receipt(p, "2026-10-31", "32000000001")) });
    const shrunk = { receipts: [receipt(permits[0], "2026-10-31", "32000000001")] };
    expect((await run("mixed_beverage", shrunk)).error).toContain("over the 50% limit");
    expect((await activeReceipts()).length).toBe(3);
    expect((await run("mixed_beverage", shrunk, undefined, true)).counts?.rowsRemoved).toBe(2);
  });
});

describe("franchise taxpayer import", () => {
  async function storeReceipts(taxpayers: string[]) {
    const a = await licence();
    await prisma.mixedBeverageReceipt.createMany({
      data: taxpayers.map((taxpayerNumber, i) => ({
        permitNumber: a,
        taxpayerNumber,
        obligationMonth: new Date(Date.UTC(2020, i, 1)),
      })),
    });
  }

  const taxpayer = (n: number) => `3${String(n).padStart(10, "0")}`;
  const franchiseRow = (number: string): Raw => ({
    taxpayer_number: number,
    taxpayer_organizational_type: "CL",
    secretary_of_state_sos_or_coa_file_number: "0800000001",
    sos_charter_date: "2019-03-04T00:00:00.000",
    _621111: "722410",
  });

  it("looks up only stored entity numbers, in batches, and stores what the source returns", async () => {
    const numbers = Array.from({ length: TAXPAYER_BATCH + 1 }, (_, i) => taxpayer(i + 1));
    await storeReceipts(numbers);
    const seen: Seen = { where: [], urls: [] };
    const summary = await run("franchise", { franchise: numbers.slice(0, 50).map(franchiseRow) }, seen);

    expect(summary).toMatchObject({ status: "succeeded", counts: { rowsInserted: 50 } });
    expect(seen.where).toHaveLength(2);
    const sent = seen.where.flatMap((w) => w.match(/'(\d+)'/g) ?? []);
    expect(sent).toHaveLength(TAXPAYER_BATCH + 1);
    expect(sent.some((s) => s.startsWith("'1"))).toBe(false);
    const stored = await prisma.franchiseTaxpayer.findUniqueOrThrow({ where: { taxpayerNumber: numbers[0] } });
    expect(stored).toMatchObject({ organizationType: "CL", naicsCode: "722410", sosCharterDate: new Date(Date.UTC(2019, 2, 4)) });

    const again = await run("franchise", { franchise: numbers.slice(0, 50).map(franchiseRow) });
    expect(again.counts).toEqual({ rowsInserted: 0, rowsUpdated: 0, rowsUnchanged: 50, rowsRemoved: 0 });
  });

  it("fails when a batch returns more rows than numbers asked for", async () => {
    await storeReceipts([taxpayer(1)]);
    const summary = await run("franchise", { franchise: [franchiseRow(taxpayer(1)), franchiseRow(taxpayer(1))] });
    expect(summary.error).toBe("a batch returned 2 rows for 1 taxpayer numbers");
    expect(await prisma.franchiseTaxpayer.count()).toBe(0);
  });
});

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { getSourceAsOf } from "./as-of";
import { deleteByPrefix, withRollback } from "./test-helpers";

// Shared CI database: this file's ImportRun rows carry PREFIX in `error` (test-only marker),
// use dates later than any seed run, and are rolled back.
const PREFIX = "T3-ASOF";

afterAll(async () => {
  await deleteByPrefix(PREFIX);
  await prisma.$disconnect();
});

const at = (iso: string) => new Date(iso);

describe("Source: TABC, as of", () => {
  it("uses the latest succeeded run for the dataset, ignoring running and failed runs and the other dataset", () =>
    withRollback(async (tx) => {
      const common = { dataset: "tabc_licenses" as const, error: PREFIX, startedAt: at("2099-01-01T00:00:00Z") };
      await tx.importRun.create({
        data: { ...common, status: "succeeded", finishedAt: at("2099-01-01T01:00:00Z"), sourceRowsUpdatedAt: at("2098-12-31T00:00:00Z") },
      });
      await tx.importRun.create({
        data: { ...common, status: "succeeded", finishedAt: at("2099-01-02T01:00:00Z"), sourceRowsUpdatedAt: at("2099-01-01T12:00:00Z") },
      });
      await tx.importRun.create({ data: { ...common, status: "failed", finishedAt: at("2099-01-03T01:00:00Z") } });
      await tx.importRun.create({ data: { ...common, status: "running", startedAt: at("2099-01-04T00:00:00Z") } });
      await tx.importRun.create({
        data: { ...common, dataset: "tabc_pending", status: "succeeded", finishedAt: at("2099-01-05T01:00:00Z") },
      });
      expect(await getSourceAsOf(tx, "tabc_licenses")).toEqual(at("2099-01-01T12:00:00Z"));
    }));

  it("falls back to the run's finish time when the source gave no update time", () =>
    withRollback(async (tx) => {
      await tx.importRun.create({
        data: { dataset: "tabc_pending", error: PREFIX, status: "succeeded", finishedAt: at("2099-02-01T01:00:00Z") },
      });
      expect(await getSourceAsOf(tx, "tabc_pending")).toEqual(at("2099-02-01T01:00:00Z"));
    }));

  it("is null before any import has succeeded (runs deleted only inside this rolled-back test)", () =>
    withRollback(async (tx) => {
      await tx.importRun.deleteMany({});
      await tx.importRun.create({ data: { dataset: "tabc_licenses", error: PREFIX, status: "failed" } });
      expect(await getSourceAsOf(tx, "tabc_licenses")).toBeNull();
      expect(await getSourceAsOf(tx, "tabc_pending")).toBeNull();
    }));
});

import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { DatasetConfig, ExistingRow } from "./datasets.ts";
import { ImportError } from "./errors.ts";

// Writes one complete, validated fetch in one transaction (T2 plan § 5).
// Unchanged rows are never written (Arvin, T2 plan Q5), so a re-run is a no-op.

/** Postgres allows 65,535 bind parameters per statement; ~30 columns × 1,000 rows stays under. */
const CHUNK = 1_000;
const TRANSACTION_TIMEOUT_MS = 10 * 60_000;

export type ApplyCounts = {
  rowsInserted: number;
  rowsUpdated: number;
  rowsUnchanged: number;
  rowsRemoved: number;
};

export type ApplyInput<F> = {
  prisma: PrismaClient;
  config: DatasetConfig<F>;
  runId: string;
  runStartedAt: Date;
  rows: F[];
  rowsFetched: number;
  sourceRowsUpdatedAt: Date;
  allowMassRemoval: boolean;
};

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

export function sameFields<F extends object>(fetched: F, existing: ExistingRow<F>): boolean {
  return (Object.keys(fetched) as (keyof F)[]).every((key) => sameValue(fetched[key], existing[key]));
}

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

export async function applyImport<F extends object>(input: ApplyInput<F>): Promise<ApplyCounts> {
  const { prisma, config, runId, runStartedAt: seenAt } = input;

  return prisma.$transaction(
    async (tx) => {
      // A second run of the same dataset fails here instead of racing this one.
      const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(hashtext(${`tabc_import:${config.dataset}`})) AS locked`;
      if (!lock?.locked) throw new ImportError("another import of this dataset is running");

      const store = config.store(tx);
      const existing = await store.findAll();
      const byKey = new Map(existing.map((row) => [config.key(row), row]));

      const inserts: F[] = [];
      const updates: { id: string; fields: F }[] = [];
      let unchanged = 0;
      const seen = new Set<string>();
      for (const fields of input.rows) {
        const key = config.key(fields);
        seen.add(key);
        const current = byKey.get(key);
        if (!current) inserts.push(fields);
        else if (current.removedFromSourceAt !== null || !sameFields(fields, current)) updates.push({ id: current.id, fields });
        else unchanged++;
      }

      const active = existing.filter((row) => row.removedFromSourceAt === null);
      const removedIds = active.filter((row) => !seen.has(config.key(row))).map((row) => row.id);
      if (!input.allowMassRemoval && active.length > 0 && removedIds.length / active.length > config.massRemovalLimit) {
        throw new ImportError(
          `run would mark ${removedIds.length} of ${active.length} active rows removed, over the ` +
            `${Math.round(config.massRemovalLimit * 100)}% limit; check the source, then re-run with --allow-mass-removal`,
        );
      }

      for (const batch of chunks(inserts)) {
        await store.createMany(
          batch.map((fields) => ({ ...fields, firstSeenAt: seenAt, lastSeenAt: seenAt, lastImportRunId: runId })),
        );
      }
      for (const { id, fields } of updates) {
        await store.update(id, { ...fields, lastSeenAt: seenAt, removedFromSourceAt: null, lastImportRunId: runId });
      }
      for (const batch of chunks(removedIds)) {
        await store.markRemoved(batch, { removedFromSourceAt: seenAt, lastImportRunId: runId });
      }

      const counts: ApplyCounts = {
        rowsInserted: inserts.length,
        rowsUpdated: updates.length,
        rowsUnchanged: unchanged,
        rowsRemoved: removedIds.length,
      };
      await tx.importRun.update({
        where: { id: runId },
        data: {
          ...counts,
          status: "succeeded",
          finishedAt: new Date(),
          rowsFetched: input.rowsFetched,
          sourceRowsUpdatedAt: input.sourceRowsUpdatedAt,
        },
      });
      return counts;
    },
    { timeout: TRANSACTION_TIMEOUT_MS, maxWait: 10_000 },
  );
}

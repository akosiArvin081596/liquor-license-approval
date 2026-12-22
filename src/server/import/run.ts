import type { ImportStatus } from "../../lib/domain.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { applyImport, type ApplyCounts } from "./apply.ts";
import { DATASETS, type DatasetConfig, type DatasetName } from "./datasets.ts";
import { ImportError, safeErrorMessage } from "./errors.ts";
import type { SodaClient } from "./soda.ts";

// One import of one dataset (T2 plan § 5). The ImportRun row is written first,
// so a failure is recorded; lead rows change only if the whole fetch is good.

export const PAGE_SIZE = 10_000;

export type RunOptions = {
  prisma: PrismaClient;
  soda: SodaClient;
  pageSize?: number;
  allowMassRemoval?: boolean;
};

export type RunSummary = {
  dataset: DatasetName;
  runId: string;
  status: Extract<ImportStatus, "succeeded" | "failed">;
  rowsFetched: number;
  counts: ApplyCounts | null;
  error: string | null;
};

async function fetchAll<F>(config: DatasetConfig<F>, soda: SodaClient, pageSize: number, onPage: (n: number) => void) {
  const expected = await soda.fetchCount(config.sodaId);
  if (expected === 0) throw new ImportError("the source reports 0 rows");

  const rows: F[] = [];
  const keys = new Set<string>();
  const badFields = new Set<string>();
  let fetched = 0;
  let invalid = 0;
  let duplicates = 0;
  for (let offset = 0; ; offset += pageSize) {
    const page = await soda.fetchPage(config.sodaId, {
      select: config.select,
      order: config.sourceKey,
      limit: pageSize,
      offset,
    });
    fetched += page.length;
    onPage(fetched);
    for (const raw of page) {
      const parsed = config.parse(raw);
      if (!parsed.ok) {
        invalid++;
        parsed.badFields.forEach((field) => badFields.add(field));
        continue;
      }
      const key = config.key(parsed.fields);
      if (keys.has(key)) duplicates++;
      else {
        keys.add(key);
        rows.push(parsed.fields);
      }
    }
    if (page.length < pageSize || fetched > expected) break;
  }

  if (invalid > 0) {
    const fields = [...badFields].sort().slice(0, 10).join(", ");
    throw new ImportError(`${invalid} rows failed validation (fields: ${fields})`);
  }
  if (duplicates > 0) throw new ImportError(`${duplicates} duplicate ${config.sourceKey} values in the source`);
  if (fetched !== expected) {
    throw new ImportError(`fetched ${fetched} rows but the source reports ${expected}; it may have changed during the fetch`);
  }
  return { rows, fetched };
}

export async function runImport(name: DatasetName, options: RunOptions): Promise<RunSummary> {
  const config = DATASETS[name] as DatasetConfig<object>;
  const { prisma, soda } = options;
  const run = await prisma.importRun.create({ data: { dataset: config.dataset } });
  let rowsFetched = 0;

  try {
    const before = await soda.fetchRowsUpdatedAt(config.sodaId);
    const { rows, fetched } = await fetchAll(config, soda, options.pageSize ?? PAGE_SIZE, (n) => {
      rowsFetched = n;
    });
    const after = await soda.fetchRowsUpdatedAt(config.sodaId);
    if (after.getTime() !== before.getTime()) throw new ImportError("the source was updated during the fetch");

    const counts = await applyImport({
      prisma,
      config,
      runId: run.id,
      runStartedAt: run.startedAt,
      rows,
      rowsFetched: fetched,
      sourceRowsUpdatedAt: before,
      allowMassRemoval: options.allowMassRemoval ?? false,
    });
    return { dataset: name, runId: run.id, status: "succeeded", rowsFetched: fetched, counts, error: null };
  } catch (err) {
    const error = safeErrorMessage(err);
    await prisma.importRun
      .update({ where: { id: run.id }, data: { status: "failed", finishedAt: new Date(), rowsFetched, error } })
      .catch(() => undefined);
    return { dataset: name, runId: run.id, status: "failed", rowsFetched, counts: null, error };
  }
}

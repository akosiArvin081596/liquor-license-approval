import type { ImportStatus } from "../../../lib/domain.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { applyImport, type ApplyCounts } from "../apply.ts";
import type { DatasetConfig } from "../datasets.ts";
import { ImportError, safeErrorMessage } from "../errors.ts";
import type { SodaClient } from "../soda.ts";
import { franchiseDataset, RECEIPT_WINDOW_MONTHS, receiptsDataset } from "./datasets.ts";
import { permitKeyForLicense, type FranchiseFields, type ReceiptFields } from "./map.ts";

// The Comptroller imports (docs/plans/C1a-official-facts.md § 5). Like T2's runImport, the run
// is recorded first and rows change only after the whole fetch is complete and valid. They differ
// in what they fetch: a recent window of receipts, then only the taxpayers those receipts name.

export const RECEIPT_PAGE_SIZE = 10_000;
/** Taxpayer numbers per `IN (...)` request: keeps each URL well under common length limits. */
export const TAXPAYER_BATCH = 100;

export type ComptrollerName = "mixed_beverage" | "franchise";

export type ComptrollerOptions = {
  prisma: PrismaClient;
  soda: SodaClient;
  pageSize?: number;
  allowMassRemoval?: boolean;
};

export type ComptrollerSummary = {
  name: ComptrollerName;
  runId: string;
  status: Extract<ImportStatus, "succeeded" | "failed">;
  rowsFetched: number;
  counts: ApplyCounts | null;
  error: string | null;
};

type Fetched<F> = { rows: F[]; fetched: number };

/** The last day of the month `months` before the given month-end date, as a SoQL literal. */
export function windowStart(newestMonth: string, months = RECEIPT_WINDOW_MONTHS): string {
  const [y, m] = newestMonth.slice(0, 7).split("-").map(Number);
  if (!y || !m) throw new ImportError("the newest obligation month is not a date");
  return `${new Date(Date.UTC(y, m - months, 0)).toISOString().slice(0, 10)}T00:00:00`;
}

/** Parses every row, then fails on any invalid row or repeated key, as T2 does. */
function collect<F>(config: DatasetConfig<F>, raws: unknown[]): F[] {
  const rows: F[] = [];
  const keys = new Set<string>();
  const badFields = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  for (const raw of raws) {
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
  if (invalid > 0) {
    const fields = [...badFields].sort().slice(0, 10).join(", ");
    throw new ImportError(`${invalid} rows failed validation (fields: ${fields})`);
  }
  if (duplicates > 0) throw new ImportError(`${duplicates} duplicate ${config.sourceKey} values in the source`);
  return rows;
}

async function fetchReceipts(options: ComptrollerOptions, onPage: (n: number) => void): Promise<Fetched<ReceiptFields>> {
  const { prisma, soda } = options;
  const config = receiptsDataset;
  const pageSize = options.pageSize ?? RECEIPT_PAGE_SIZE;

  const newest = await soda.fetchMax(config.sodaId, "obligation_end_date_yyyymmdd");
  if (!newest) throw new ImportError("the source has no obligation months");
  const where = `obligation_end_date_yyyymmdd > '${windowStart(newest)}'`;
  const expected = await soda.fetchCount(config.sodaId, where);
  if (expected === 0) throw new ImportError("the source reports 0 rows in the window");

  const raws: unknown[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await soda.fetchPage(config.sodaId, { select: config.select, order: config.sourceKey, limit: pageSize, offset, where });
    raws.push(...page);
    onPage(raws.length);
    if (page.length < pageSize || raws.length > expected) break;
  }
  if (raws.length !== expected) {
    throw new ImportError(`fetched ${raws.length} rows but the source reports ${expected}; it may have changed during the fetch`);
  }

  // Only permits that belong to a licence still in TABC's source are kept.
  const licences = await prisma.license.findMany({
    where: { removedFromSourceAt: null },
    select: { licenseType: true, licenseId: true },
  });
  const permits = new Set(licences.map((l) => permitKeyForLicense(l.licenseType, l.licenseId)));
  const rows = collect(config, raws).filter((row) => permits.has(row.permitNumber));
  return { rows, fetched: raws.length };
}

async function fetchFranchise(options: ComptrollerOptions, onPage: (n: number) => void): Promise<Fetched<FranchiseFields>> {
  const { prisma, soda } = options;
  const config = franchiseDataset;

  const found = await prisma.mixedBeverageReceipt.findMany({
    where: { removedFromSourceAt: null, taxpayerNumber: { not: null } },
    distinct: ["taxpayerNumber"],
    select: { taxpayerNumber: true },
  });
  // Stored numbers are already 11 digits and never start with 1 (map.ts); checked again here
  // because they go into a SoQL literal.
  const numbers = found.map((r) => r.taxpayerNumber).filter((n): n is string => n !== null && /^[02-9]\d{10}$/.test(n));
  if (numbers.length === 0) throw new ImportError("no taxpayer numbers to look up; run mixed_beverage first");

  const raws: unknown[] = [];
  for (let i = 0; i < numbers.length; i += TAXPAYER_BATCH) {
    const batch = numbers.slice(i, i + TAXPAYER_BATCH);
    const where = `taxpayer_number in (${batch.map((n) => `'${n}'`).join(",")})`;
    // One row per taxpayer at most, so a page larger than the batch holds the whole answer.
    const page = await soda.fetchPage(config.sodaId, {
      select: config.select,
      order: config.sourceKey,
      limit: TAXPAYER_BATCH * 2,
      offset: 0,
      where,
    });
    if (page.length > batch.length) throw new ImportError(`a batch returned ${page.length} rows for ${batch.length} taxpayer numbers`);
    raws.push(...page);
    onPage(raws.length);
  }
  return { rows: collect(config, raws), fetched: raws.length };
}

const RUNNERS = {
  mixed_beverage: { config: receiptsDataset as DatasetConfig<object>, fetch: fetchReceipts },
  franchise: { config: franchiseDataset as DatasetConfig<object>, fetch: fetchFranchise },
} as const;

export async function runComptrollerImport(name: ComptrollerName, options: ComptrollerOptions): Promise<ComptrollerSummary> {
  const { config, fetch } = RUNNERS[name];
  const { prisma, soda } = options;
  const run = await prisma.importRun.create({ data: { dataset: config.dataset } });
  let rowsFetched = 0;

  try {
    const before = await soda.fetchRowsUpdatedAt(config.sodaId);
    const { rows, fetched } = await fetch(options, (n) => {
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
    return { name, runId: run.id, status: "succeeded", rowsFetched: fetched, counts, error: null };
  } catch (err) {
    const error = safeErrorMessage(err);
    await prisma.importRun
      .update({ where: { id: run.id }, data: { status: "failed", finishedAt: new Date(), rowsFetched, error } })
      .catch(() => undefined);
    return { name, runId: run.id, status: "failed", rowsFetched, counts: null, error };
  }
}

import type { ImportDataset } from "@/lib/domain";

import type { LeadsDb } from "./leads-db";

/**
 * The "as of" time for a dataset: the source's own update time from the latest succeeded import,
 * or when that import finished if the source gave none. Null before any import has succeeded.
 */
export async function getSourceAsOf(db: LeadsDb, dataset: ImportDataset): Promise<Date | null> {
  const run = await db.importRun.findFirst({
    where: { dataset, status: "succeeded" },
    orderBy: [{ finishedAt: { sort: "desc", nulls: "last" } }, { startedAt: "desc" }],
    select: { sourceRowsUpdatedAt: true, finishedAt: true, startedAt: true },
  });
  if (!run) return null;
  return run.sourceRowsUpdatedAt ?? run.finishedAt ?? run.startedAt;
}

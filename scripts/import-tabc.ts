// Imports TABC's public datasets from data.texas.gov into this app's lead tables.
// Run: pnpm import:tabc [--dataset=licenses|pending] [--allow-mass-removal]
// Needs DATABASE_URL; SOCRATA_APP_TOKEN is optional. Prints counts only, never row
// values or the token. Exits 1 if any dataset failed.
import { parseArgs } from "node:util";

import { prisma } from "../src/lib/db.ts";
import { DATASETS, type DatasetName } from "../src/server/import/datasets.ts";
import { runImport, type RunSummary } from "../src/server/import/run.ts";
import { createSodaClient } from "../src/server/import/soda.ts";

function isDatasetName(value: string): value is DatasetName {
  return Object.hasOwn(DATASETS, value);
}

function describe(summary: RunSummary, seconds: number): string {
  const head = `${DATASETS[summary.dataset].dataset} ${summary.status} run=${summary.runId} fetched=${summary.rowsFetched}`;
  if (summary.counts) {
    const c = summary.counts;
    return `${head} inserted=${c.rowsInserted} updated=${c.rowsUpdated} unchanged=${c.rowsUnchanged} removed=${c.rowsRemoved} seconds=${seconds}`;
  }
  return `${head} seconds=${seconds} error="${summary.error}"`;
}

const { values } = parseArgs({
  options: {
    dataset: { type: "string" },
    "allow-mass-removal": { type: "boolean", default: false },
  },
});

const requested = values.dataset;
if (requested !== undefined && !isDatasetName(requested)) {
  console.error(`Unknown --dataset. Use one of: ${Object.keys(DATASETS).join(", ")}`);
  process.exit(2);
}
const names: DatasetName[] = requested ? [requested] : ["licenses", "pending"];
const soda = createSodaClient({ appToken: process.env.SOCRATA_APP_TOKEN });

try {
  for (const name of names) {
    const started = Date.now();
    const summary = await runImport(name, { prisma, soda, allowMassRemoval: values["allow-mass-removal"] });
    console.log(describe(summary, Math.round((Date.now() - started) / 1_000)));
    if (summary.status === "failed") process.exitCode = 1;
  }
} finally {
  await prisma.$disconnect();
}

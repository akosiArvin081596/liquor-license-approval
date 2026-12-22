// Imports TABC's public datasets, then the Texas Comptroller facts joined to them, from
// data.texas.gov into this app's tables.
// Run: pnpm import:tabc [--dataset=licenses|pending|mixed_beverage|franchise] [--allow-mass-removal]
// With no --dataset it runs all four in that order: mixed_beverage keeps only permits of known
// licences, and franchise looks up the taxpayers mixed_beverage stored.
// Needs DATABASE_URL; SOCRATA_APP_TOKEN is optional. Prints counts only, never row
// values or the token. Exits 1 if any dataset failed.
import { parseArgs } from "node:util";

import { prisma } from "../src/lib/db.ts";
import { runComptrollerImport, type ComptrollerName } from "../src/server/import/comptroller/run.ts";
import { DATASETS, type DatasetName } from "../src/server/import/datasets.ts";
import { runImport } from "../src/server/import/run.ts";
import { createSodaClient } from "../src/server/import/soda.ts";

const COMPTROLLER: Record<ComptrollerName, string> = {
  mixed_beverage: "comptroller_mixed_beverage",
  franchise: "comptroller_franchise",
};
const ALL = ["licenses", "pending", "mixed_beverage", "franchise"] as const;
type Name = (typeof ALL)[number];

type Summary = {
  runId: string;
  status: "succeeded" | "failed";
  rowsFetched: number;
  counts: { rowsInserted: number; rowsUpdated: number; rowsUnchanged: number; rowsRemoved: number } | null;
  error: string | null;
};

function isName(value: string): value is Name {
  return (ALL as readonly string[]).includes(value);
}

function isTabc(name: Name): name is DatasetName {
  return Object.hasOwn(DATASETS, name);
}

function describe(dataset: string, summary: Summary, seconds: number): string {
  const head = `${dataset} ${summary.status} run=${summary.runId} fetched=${summary.rowsFetched}`;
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
if (requested !== undefined && !isName(requested)) {
  console.error(`Unknown --dataset. Use one of: ${ALL.join(", ")}`);
  process.exit(2);
}
const names: readonly Name[] = requested ? [requested] : ALL;
const soda = createSodaClient({ appToken: process.env.SOCRATA_APP_TOKEN });
const allowMassRemoval = values["allow-mass-removal"];

try {
  for (const name of names) {
    const started = Date.now();
    const summary = isTabc(name)
      ? await runImport(name, { prisma, soda, allowMassRemoval })
      : await runComptrollerImport(name, { prisma, soda, allowMassRemoval });
    const dataset = isTabc(name) ? DATASETS[name].dataset : COMPTROLLER[name];
    console.log(describe(dataset, summary, Math.round((Date.now() - started) / 1_000)));
    if (summary.status === "failed") process.exitCode = 1;
  }
} finally {
  await prisma.$disconnect();
}

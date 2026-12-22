import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { franchiseDataset, receiptsDataset } from "../../src/server/import/comptroller/datasets.ts";

// Made-up Comptroller rows for local development and CI, joined to two seed licences: one with an
// entity record, one without. Never real rows: the taxpayer number is a plain placeholder.
// Rows go through the real import parsers. Run after seedLicenses.

const SEED_TAXPAYER = "39999999999";

function monthEnd(monthsAgo: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo + 1, 0));
  return `${d.toISOString().slice(0, 10)}T00:00:00.000`;
}

function parsed<F>(parse: (raw: unknown) => { ok: true; fields: F } | { ok: false; badFields: string[] }, raw: unknown): F {
  const result = parse(raw);
  if (!result.ok) throw new Error(`seed row failed validation (fields: ${result.badFields.join(", ")})`);
  return result.fields;
}

async function succeededRun(prisma: PrismaClient, dataset: "comptroller_mixed_beverage" | "comptroller_franchise") {
  const now = new Date();
  return (
    (await prisma.importRun.findFirst({ where: { dataset, status: "succeeded" } })) ??
    (await prisma.importRun.create({ data: { dataset, status: "succeeded", finishedAt: now, sourceRowsUpdatedAt: now } }))
  );
}

export async function seedComptroller(prisma: PrismaClient): Promise<void> {
  const receiptsRun = await succeededRun(prisma, "comptroller_mixed_beverage");
  const franchiseRun = await succeededRun(prisma, "comptroller_franchise");

  // seed-L05 (MB, Harris) files with an entity; seed-L07 (MB, Travis) files as an individual.
  const raws = [1, 2, 3].flatMap((monthsAgo) => [
    {
      tabc_permit_number: "MBseed-L05",
      taxpayer_number: SEED_TAXPAYER,
      obligation_end_date_yyyymmdd: monthEnd(monthsAgo),
      liquor_receipts: String(40000 + 1000 * monthsAgo),
      wine_receipts: "8250.5",
      beer_receipts: "12000",
      cover_charge_receipts: "0",
      total_receipts: String(60250 + 1000 * monthsAgo) + ".5",
    },
    {
      tabc_permit_number: "MBseed-L07",
      taxpayer_number: "10000000000",
      obligation_end_date_yyyymmdd: monthEnd(monthsAgo),
      liquor_receipts: "3100",
      total_receipts: "3100",
    },
  ]);
  for (const raw of raws) {
    const fields = parsed(receiptsDataset.parse, raw);
    const data = { ...fields, removedFromSourceAt: null, lastImportRunId: receiptsRun.id };
    await prisma.mixedBeverageReceipt.upsert({
      where: { permitNumber_obligationMonth: { permitNumber: fields.permitNumber, obligationMonth: fields.obligationMonth } },
      create: data,
      update: data,
    });
  }

  const entity = parsed(franchiseDataset.parse, {
    taxpayer_number: SEED_TAXPAYER,
    taxpayer_organizational_type: "CL",
    secretary_of_state_sos_or_coa_file_number: "0899999999",
    sos_charter_date: "2019-03-04T00:00:00.000",
    sos_status_code: "A",
    sos_status_date: "2019-03-04T00:00:00.000",
    _621111: "722410",
  });
  const data = { ...entity, removedFromSourceAt: null, lastImportRunId: franchiseRun.id };
  await prisma.franchiseTaxpayer.upsert({ where: { taxpayerNumber: SEED_TAXPAYER }, create: data, update: data });
}

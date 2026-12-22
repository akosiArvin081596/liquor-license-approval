import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { licensesDataset, pendingDataset } from "../../src/server/import/datasets.ts";

// Made-up License and PendingApplication rows for local development and CI.
// Never real TABC rows: names are plainly fake, and keys carry a "seed-" prefix
// so they can never equal a TABC id. Rows go through the real import mappers.

type Spec = { type: string; county: string; fb?: boolean; tier?: string; isNew: boolean };

const COUNTIES = ["Harris", "Montgomery", "Travis", "Dallas", "Bexar"];

const LICENSE_SPECS: Spec[] = [
  { type: "BB", county: "Harris", tier: "Distribution", isNew: true },
  { type: "BC", county: "Montgomery", tier: "Distribution", isNew: false },
  { type: "W", county: "Harris", tier: "Distribution", isNew: false },
  { type: "X", county: "Dallas", tier: "Distribution", isNew: true },
  { type: "MB", county: "Harris", fb: true, tier: "Retail", isNew: true },
  { type: "BG", county: "Montgomery", fb: true, tier: "Retail", isNew: true },
  { type: "MB", county: "Travis", fb: true, tier: "Retail", isNew: false },
  { type: "MB", county: "Harris", tier: "Retail", isNew: true },
  { type: "BG", county: "Harris", tier: "Retail", isNew: false },
  { type: "BE", county: "Montgomery", tier: "Retail", isNew: true },
  { type: "N", county: "Bexar", tier: "Retail", isNew: false },
  { type: "NB", county: "Harris", tier: "Retail", isNew: true },
  { type: "NE", county: "Dallas", tier: "Retail", isNew: false },
  { type: "P", county: "Harris", tier: "Retail", isNew: true },
  { type: "Q", county: "Montgomery", tier: "Retail", isNew: true },
  { type: "BQ", county: "Harris", tier: "Retail", isNew: false },
  { type: "BF", county: "Travis", tier: "Retail", isNew: true },
  { type: "NT", county: "Harris", tier: "Retail", isNew: true },
  { type: "G", county: "Bexar", tier: "Manufacturing", isNew: false },
  { type: "ZZ", county: "Montgomery", tier: "Other", isNew: true },
];

const PENDING_TYPES = ["MB", "BG", "BQ", "P", "FB", "BB", "LH", "Q", "BE", "NT"];

function day(daysAgo: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
  return `${d.toISOString().slice(0, 10)}T00:00:00.000`;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function seedLicenseRows(): Record<string, unknown>[] {
  return LICENSE_SPECS.map((spec, i) => {
    const n = i + 1;
    // New rows were first issued in the last 30 days; renewals years ago, renewed recently.
    const original = spec.isNew ? day(2 + i) : day(700 + 50 * i);
    return {
      license_id: `seed-L${pad(n)}`,
      license_type: spec.type,
      tier: spec.tier,
      fb: spec.fb ? "1" : null,
      primary_status: "Active",
      license_status: "Active",
      original_issue_date: original,
      current_issued_date: spec.isNew ? original : day(3 + i),
      expiration_date: day(-360 + i),
      trade_name: `Sample Trade Co ${pad(n)}`,
      owner: `Example Owner ${pad(n)}`,
      address: `${100 + n} Placeholder Rd`,
      city: `Sampleton ${spec.county}`,
      state: "TX",
      zip: n % 2 === 0 ? `7700${n % 10}1234` : `7730${n % 10}`,
      county: spec.county,
      mail_address: `PO Box ${1000 + n}`,
      mail_city: `Sampleton ${spec.county}`,
      mail_state: "TX",
      mail_zip: `7700${n % 10}`,
    };
  });
}

export function seedPendingRows(): Record<string, unknown>[] {
  return PENDING_TYPES.map((type, i) => {
    const n = i + 1;
    const county = COUNTIES[i % COUNTIES.length];
    return {
      application_id: `seed-A${pad(n)}`,
      license_type: type,
      applicationstatus: i % 2 === 0 ? "Received" : "In Review",
      submission_date: day(1 + 3 * i),
      trade_name: `Pending Sample Co ${pad(n)}`,
      owner: `Pending Example Owner ${pad(n)}`,
      address: `${200 + n} Example Ave`,
      city: `Exampleville ${county}`,
      state: "TX",
      zip: `7731${n % 10}`,
      county,
    };
  });
}

function parsed<F>(parse: (raw: unknown) => { ok: true; fields: F } | { ok: false; badFields: string[] }, raw: unknown): F {
  const result = parse(raw);
  if (!result.ok) throw new Error(`seed row failed validation (fields: ${result.badFields.join(", ")})`);
  return result.fields;
}

export async function seedLicenses(prisma: PrismaClient): Promise<void> {
  const now = new Date();
  const licenseRun =
    (await prisma.importRun.findFirst({ where: { dataset: "tabc_licenses", status: "succeeded" } })) ??
    (await prisma.importRun.create({
      data: { dataset: "tabc_licenses", status: "succeeded", finishedAt: now, sourceRowsUpdatedAt: now },
    }));
  const pendingRun =
    (await prisma.importRun.findFirst({ where: { dataset: "tabc_pending", status: "succeeded" } })) ??
    (await prisma.importRun.create({
      data: { dataset: "tabc_pending", status: "succeeded", finishedAt: now, sourceRowsUpdatedAt: now },
    }));

  const licenseRows = seedLicenseRows();
  for (const [i, raw] of licenseRows.entries()) {
    const fields = parsed(licensesDataset.parse, raw);
    // The last seed licence shows a row that has left the source.
    const removedFromSourceAt = i === licenseRows.length - 1 ? now : null;
    const data = { ...fields, removedFromSourceAt, lastImportRunId: licenseRun.id };
    await prisma.license.upsert({ where: { licenseId: fields.licenseId }, create: data, update: data });
  }

  for (const raw of seedPendingRows()) {
    const fields = parsed(pendingDataset.parse, raw);
    const data = { ...fields, lastImportRunId: pendingRun.id };
    await prisma.pendingApplication.upsert({
      where: { applicationId: fields.applicationId },
      create: data,
      update: data,
    });
  }
}

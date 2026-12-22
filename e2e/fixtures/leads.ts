import { randomUUID } from "node:crypto";

import type { LeadCategory, PrismaClient } from "../../src/generated/prisma/client.ts";
import { addDays, texasToday } from "../../src/server/leads/window.ts";

// Made-up licences, pending applications and import runs for e2e/leads.spec.ts. Every key is
// E2E-T3- plus a UUID, every name carries this run's token, and `removeLeadFixtures` deletes
// only these rows. Nothing here is a real TABC record or a real person.

export type LicenseFixture = {
  label: string;
  tradeName: string;
  owner: string;
  category: LeadCategory;
  licenseType: string;
  county: string;
  city: string;
  zip5: string;
  daysAgo: number;
  removed?: boolean;
  /** Set by createLeadFixtures: the row id (detail URLs) and the made-up TABC number. */
  id?: string;
  key?: string;
};

/** Every fixture row has this made-up premises address; only the city and ZIP differ. */
export const FIXTURE_STREET = "1200 Example Industrial Blvd";

export type PendingFixture = Omit<LicenseFixture, "daysAgo"> & { daysAgo: number; status: string };

export type LeadFixtures = {
  token: string;
  asOf: Date;
  licenses: Record<string, LicenseFixture>;
  pending: Record<string, PendingFixture>;
  importRunIds: string[];
};

const PREFIX = "E2E-T3-";

function licenseFixtures(token: string): LicenseFixture[] {
  const base = { owner: `Sample Holdings ${token} LLC`, city: "Houston", zip5: "77002", county: "Harris" };
  return [
    { ...base, label: "distHarris", tradeName: `Example Beverage Distributors ${token}`, category: "distributor", licenseType: "BB", daysAgo: 1 },
    {
      ...base,
      label: "barMontgomery",
      tradeName: `Example Woodlands Taproom ${token}`,
      owner: `Casey Example ${token}`,
      category: "bar",
      licenseType: "MB",
      county: "Montgomery",
      city: "The Woodlands",
      zip5: "77380",
      daysAgo: 2,
    },
    { ...base, label: "storeHarris", tradeName: `Example Corner Wine ${token}`, category: "package_store", licenseType: "P", city: "Spring", zip5: "77373", daysAgo: 3 },
    { ...base, label: "barBrazos", tradeName: `Example Aggie Lounge ${token}`, category: "bar", licenseType: "BG", county: "Brazos", city: "College Station", zip5: "77840", daysAgo: 1 },
    { ...base, label: "firstDay", tradeName: `Example First Day Cantina ${token}`, category: "restaurant", licenseType: "MB", daysAgo: 30 },
    { ...base, label: "dayBefore", tradeName: `Example Day Before Grill ${token}`, category: "restaurant", licenseType: "MB", daysAgo: 31 },
    { ...base, label: "removed", tradeName: `Example Closed Bar ${token}`, category: "bar", licenseType: "MB", daysAgo: 4, removed: true },
  ];
}

function pendingFixtures(token: string): PendingFixture[] {
  const base = { owner: `Sample Applicant ${token} LLC`, city: "Houston", zip5: "77002", county: "Harris" };
  return [
    { ...base, label: "pendingDist", tradeName: `Example Supply Wholesale ${token}`, category: "distributor", licenseType: "BB", status: "In Review", daysAgo: 5 },
    { ...base, label: "pendingBar", tradeName: `Example Pending Lounge ${token}`, category: "bar", licenseType: "MB", status: "Received", county: "Montgomery", city: "Conroe", zip5: "77301", daysAgo: 10 },
    { ...base, label: "pendingRemoved", tradeName: `Example Withdrawn Bar ${token}`, category: "bar", licenseType: "MB", status: "Received", daysAgo: 6, removed: true },
  ];
}

export async function createLeadFixtures(prisma: PrismaClient, now = new Date()): Promise<LeadFixtures> {
  const token = `T3${randomUUID().slice(0, 8)}`;
  const today = texasToday(now);
  const licenses = licenseFixtures(token);
  const pending = pendingFixtures(token);
  for (const f of [...licenses, ...pending]) {
    f.id = `e2e-t3-${randomUUID()}`;
    f.key = `${PREFIX}${randomUUID()}`;
  }

  await prisma.license.createMany({
    data: licenses.map((f) => ({
      id: f.id,
      licenseId: f.key!,
      licenseType: f.licenseType,
      category: f.category,
      tier: f.category === "distributor" ? "Distribution" : "Retail",
      tradeName: f.tradeName,
      owner: f.owner,
      address: FIXTURE_STREET,
      city: f.city,
      zip: `${f.zip5}-0000`,
      zip5: f.zip5,
      county: f.county,
      state: "TX",
      mailAddress: "PO Box 0000",
      mailCity: f.city,
      mailState: "TX",
      mailZip: f.zip5,
      originalIssueDate: addDays(today, -f.daysAgo),
      currentIssuedDate: addDays(today, -f.daysAgo),
      expirationDate: addDays(today, 730 - f.daysAgo),
      licenseStatus: "Active",
      removedFromSourceAt: f.removed ? now : null,
    })),
  });
  await prisma.pendingApplication.createMany({
    data: pending.map((f) => ({
      id: f.id,
      applicationId: f.key!,
      licenseType: f.licenseType,
      category: f.category,
      applicationStatus: f.status,
      tradeName: f.tradeName,
      owner: f.owner,
      address: FIXTURE_STREET,
      city: f.city,
      zip5: f.zip5,
      county: f.county,
      state: "TX",
      submissionDate: addDays(today, -f.daysAgo),
      removedFromSourceAt: f.removed ? now : null,
    })),
  });

  // Finished now, so they are newer than any seed run and the "as of" line shows this date.
  const runs = await Promise.all(
    (["tabc_licenses", "tabc_pending"] as const).map((dataset) =>
      prisma.importRun.create({
        data: { dataset, status: "succeeded", startedAt: now, finishedAt: now, sourceRowsUpdatedAt: now },
      }),
    ),
  );

  return {
    token,
    asOf: now,
    licenses: Object.fromEntries(licenses.map((f) => [f.label, f])),
    pending: Object.fromEntries(pending.map((f) => [f.label, f])),
    importRunIds: runs.map((r) => r.id),
  };
}

export async function removeLeadFixtures(prisma: PrismaClient, fixtures: LeadFixtures | undefined): Promise<void> {
  await prisma.license.deleteMany({ where: { licenseId: { startsWith: PREFIX } } });
  await prisma.pendingApplication.deleteMany({ where: { applicationId: { startsWith: PREFIX } } });
  if (fixtures) await prisma.importRun.deleteMany({ where: { id: { in: fixtures.importRunIds } } });
}

import type { Prisma } from "@/lib/db";
import { safeNext } from "@/lib/safe-next";

import type { LeadsDb } from "./leads-db";

// One record for the lead detail view. Only public TABC fields; bookkeeping columns stay out.

const licenseDetailSelect = {
  id: true,
  licenseId: true,
  licenseType: true,
  category: true,
  tier: true,
  subordinates: true,
  foodAndBeverage: true,
  primaryStatus: true,
  secondaryStatus: true,
  licenseStatus: true,
  originalIssueDate: true,
  currentIssuedDate: true,
  expirationDate: true,
  statusChangeDate: true,
  tradeName: true,
  owner: true,
  address: true,
  address2: true,
  city: true,
  state: true,
  zip: true,
  county: true,
  mailAddress: true,
  mailAddress2: true,
  mailCity: true,
  mailState: true,
  mailZip: true,
} satisfies Prisma.LicenseSelect;

const applicationDetailSelect = {
  id: true,
  applicationId: true,
  licenseType: true,
  category: true,
  applicationStatus: true,
  submissionDate: true,
  primaryLicenseId: true,
  subordinateLicenseId: true,
  tradeName: true,
  owner: true,
  address: true,
  address2: true,
  city: true,
  state: true,
  zip: true,
  county: true,
} satisfies Prisma.PendingApplicationSelect;

export type LicenseDetail = Prisma.LicenseGetPayload<{ select: typeof licenseDetailSelect }>;
export type ApplicationDetail = Prisma.PendingApplicationGetPayload<{ select: typeof applicationDetailSelect }>;

// Row ids are cuids; anything far longer is not one of ours and needs no database round trip.
const MAX_ID_LENGTH = 64;

/** A licence still in the source, or null (missing, removed from the source, or not an id). */
export async function getLicense(db: LeadsDb, id: string): Promise<LicenseDetail | null> {
  if (id.length > MAX_ID_LENGTH) return null;
  return db.license.findFirst({ where: { id, removedFromSourceAt: null }, select: licenseDetailSelect });
}

/** A pending application still in the source, or null. */
export async function getPendingApplication(db: LeadsDb, id: string): Promise<ApplicationDetail | null> {
  if (id.length > MAX_ID_LENGTH) return null;
  return db.pendingApplication.findFirst({ where: { id, removedFromSourceAt: null }, select: applicationDetailSelect });
}

/** Where "Back to results" goes: the list URL the row came from, limited to this site's lists. */
export function backHref(back: string | string[] | undefined, fallback: string): string {
  const value = Array.isArray(back) ? back[0] : back;
  // safeNext turns anything off-site into "/", so only a value it leaves unchanged is kept.
  if (!value || safeNext(value) !== value) return fallback;
  const path = value.split("?")[0];
  return path === "/" || path === "/search" || path === "/pending" ? value : fallback;
}

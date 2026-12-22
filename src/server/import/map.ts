import { z } from "zod";

import { categorize } from "../../lib/categories.ts";
import type { LeadCategory } from "../../lib/domain.ts";

// SODA rows (docs/plans/T2-import.md § 2): numbers arrive as strings, dates as
// zone-less ISO timestamps, and null fields are left out of the JSON entirely.

const text = z.string().optional().nullable();
const required = z.string().trim().min(1);
const numeric = z.union([z.string(), z.number()]).optional().nullable();
const wholeNumber = z
  .union([z.string().regex(/^\d+$/), z.number().int().nonnegative()])
  .optional()
  .nullable();
const sodaDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]*)?$/)
  .optional()
  .nullable();

export const licenseRowSchema = z.object({
  license_id: z.union([required, z.number()]),
  license_type: required,
  tier: text,
  subordinates: text,
  fb: wholeNumber,
  primary_status: text,
  secondary_status: text,
  license_status: text,
  original_issue_date: sodaDate,
  current_issued_date: sodaDate,
  expiration_date: sodaDate,
  status_change_date: sodaDate,
  trade_name: text,
  owner: text,
  address: text,
  address_2: text,
  city: text,
  state: text,
  zip: text,
  county: text,
  mail_address: text,
  mail_address_2: text,
  mail_city: text,
  mail_state: text,
  mail_zip: text,
  application_id: numeric,
  application_submission_date: sodaDate,
});

export const pendingRowSchema = z.object({
  application_id: z.union([required, z.number()]),
  license_type: required,
  applicationstatus: required,
  submission_date: sodaDate,
  primary_license_id: numeric,
  subordinate_license_id: numeric,
  trade_name: text,
  owner: text,
  address: text,
  address_2: text,
  city: text,
  state: text,
  zip: text,
  county: text,
});

/** The source fields each dataset selects; phone and unused fields never leave TABC. */
export const LICENSE_SELECT = Object.keys(licenseRowSchema.shape);
export const PENDING_SELECT = Object.keys(pendingRowSchema.shape);

export type LicenseFields = {
  licenseId: string;
  licenseType: string;
  category: LeadCategory;
  tier: string | null;
  subordinates: string | null;
  foodAndBeverage: boolean;
  primaryStatus: string | null;
  secondaryStatus: string | null;
  licenseStatus: string | null;
  originalIssueDate: Date | null;
  currentIssuedDate: Date | null;
  expirationDate: Date | null;
  statusChangeDate: Date | null;
  tradeName: string | null;
  owner: string | null;
  address: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  zip5: string | null;
  county: string | null;
  mailAddress: string | null;
  mailAddress2: string | null;
  mailCity: string | null;
  mailState: string | null;
  mailZip: string | null;
  applicationId: string | null;
  applicationSubmissionDate: Date | null;
};

export type PendingFields = {
  applicationId: string;
  licenseType: string;
  category: LeadCategory;
  applicationStatus: string;
  submissionDate: Date | null;
  primaryLicenseId: string | null;
  subordinateLicenseId: string | null;
  tradeName: string | null;
  owner: string | null;
  address: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  zip5: string | null;
  county: string | null;
};

export function cleanText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function idText(value: string | number | null | undefined): string | null {
  return value === null || value === undefined ? null : cleanText(String(value));
}

/** First five digits of a 5- or 9-digit ZIP, or null. */
export function toZip5(zip: string | null | undefined): string | null {
  const digits = (zip ?? "").replace(/\D/g, "");
  return digits.length >= 5 ? digits.slice(0, 5) : null;
}

/**
 * A SODA calendar date as UTC midnight of the same calendar day. new Date() on
 * a zone-less string would read it in the machine's zone and can shift the day.
 */
export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    throw new RangeError("invalid calendar date");
  }
  return date;
}

/** TABC's fb field is a SODA number: "1" when the licence holds the FB certificate. */
export function toFlag(value: string | number | null | undefined): boolean {
  return value !== null && value !== undefined && Number(value) > 0;
}

export function mapLicenseRow(row: z.infer<typeof licenseRowSchema>): LicenseFields {
  const licenseType = row.license_type.trim();
  const tier = cleanText(row.tier);
  const foodAndBeverage = toFlag(row.fb);
  return {
    licenseId: String(row.license_id).trim(),
    licenseType,
    category: categorize({ licenseType, tier, foodAndBeverage }),
    tier,
    subordinates: cleanText(row.subordinates),
    foodAndBeverage,
    primaryStatus: cleanText(row.primary_status),
    secondaryStatus: cleanText(row.secondary_status),
    licenseStatus: cleanText(row.license_status),
    originalIssueDate: toDate(row.original_issue_date),
    currentIssuedDate: toDate(row.current_issued_date),
    expirationDate: toDate(row.expiration_date),
    statusChangeDate: toDate(row.status_change_date),
    tradeName: cleanText(row.trade_name),
    owner: cleanText(row.owner),
    address: cleanText(row.address),
    address2: cleanText(row.address_2),
    city: cleanText(row.city),
    state: cleanText(row.state),
    zip: cleanText(row.zip),
    zip5: toZip5(row.zip),
    county: cleanText(row.county),
    mailAddress: cleanText(row.mail_address),
    mailAddress2: cleanText(row.mail_address_2),
    mailCity: cleanText(row.mail_city),
    mailState: cleanText(row.mail_state),
    mailZip: cleanText(row.mail_zip),
    applicationId: idText(row.application_id),
    applicationSubmissionDate: toDate(row.application_submission_date),
  };
}

export function mapPendingRow(row: z.infer<typeof pendingRowSchema>): PendingFields {
  const licenseType = row.license_type.trim();
  return {
    applicationId: String(row.application_id).trim(),
    licenseType,
    // The pending dataset has no fb field, so a pending MB or BG maps to bar.
    category: categorize({ licenseType }),
    applicationStatus: row.applicationstatus.trim(),
    submissionDate: toDate(row.submission_date),
    primaryLicenseId: idText(row.primary_license_id),
    subordinateLicenseId: idText(row.subordinate_license_id),
    tradeName: cleanText(row.trade_name),
    owner: cleanText(row.owner),
    address: cleanText(row.address),
    address2: cleanText(row.address_2),
    city: cleanText(row.city),
    state: cleanText(row.state),
    zip: cleanText(row.zip),
    zip5: toZip5(row.zip),
    county: cleanText(row.county),
  };
}

import { z } from "zod";

import { cleanText, toDate } from "../map.ts";

// Comptroller SODA rows (docs/plans/C1a-official-facts.md § 2, field names from the live check).
// Numbers arrive as strings; only the fields C1a stores are selected.

const text = z.string().optional().nullable();
const required = z.string().trim().min(1);
const sodaDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]*)?$/)
  .optional()
  .nullable();
/** A SODA number: digits with at most two decimals. Anything else fails the run. */
const money = z
  .union([z.string().regex(/^-?\d+(\.\d{1,2})?$/), z.number()])
  .optional()
  .nullable();

export const receiptRowSchema = z.object({
  tabc_permit_number: required,
  taxpayer_number: text,
  obligation_end_date_yyyymmdd: required.pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
  liquor_receipts: money,
  wine_receipts: money,
  beer_receipts: money,
  cover_charge_receipts: money,
  total_receipts: money,
});

export const franchiseRowSchema = z.object({
  taxpayer_number: required,
  taxpayer_organizational_type: text,
  secretary_of_state_sos_or_coa_file_number: text,
  sos_charter_date: sodaDate,
  sos_status_code: text,
  sos_status_date: sodaDate,
  // The dataset's NAICS field really is named "_621111" (display name "NAICS Code").
  _621111: text,
});

export const RECEIPT_SELECT = Object.keys(receiptRowSchema.shape);
export const FRANCHISE_SELECT = Object.keys(franchiseRowSchema.shape);

/** Amounts as two-decimal strings, so a re-run compares equal to what Postgres returns. */
export type ReceiptFields = {
  permitNumber: string;
  taxpayerNumber: string | null;
  obligationMonth: Date;
  liquorReceipts: string | null;
  wineReceipts: string | null;
  beerReceipts: string | null;
  coverChargeReceipts: string | null;
  totalReceipts: string | null;
};

export type FranchiseFields = {
  taxpayerNumber: string;
  organizationType: string | null;
  sosFileNumber: string | null;
  sosCharterDate: Date | null;
  sosStatusCode: string | null;
  sosStatusDate: Date | null;
  naicsCode: string | null;
};

/** The Comptroller's permit number for a TABC licence: the type code plus license_id (live check E2–E3). */
export function permitKeyForLicense(licenseType: string, licenseId: string): string {
  return normalizePermit(`${licenseType}${licenseId}`);
}

/** One spelling for both sides of the join: no spaces, upper case. */
export function normalizePermit(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

/**
 * An entity's 11-digit taxpayer number, or null. Numbers starting with 1 are taken to be based
 * on a person's SSN, so they are never stored or sent anywhere (plan A4).
 */
export function entityTaxpayerNumber(value: string | null | undefined): string | null {
  const digits = (value ?? "").trim();
  return /^\d{11}$/.test(digits) && !digits.startsWith("1") ? digits : null;
}

export function toMoney(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  // String math, not floats: "1234.5" must stay exactly 1234.50.
  const [whole, fraction = ""] = String(value).split(".");
  const negative = whole.startsWith("-");
  const amount = `${BigInt(negative ? whole.slice(1) : whole)}.${fraction.padEnd(2, "0")}`;
  // Postgres returns zero without a sign, so "-0" is stored as "0.00".
  return negative && /[1-9]/.test(amount) ? `-${amount}` : amount;
}

export function mapReceiptRow(row: z.infer<typeof receiptRowSchema>): ReceiptFields {
  const obligationMonth = toDate(row.obligation_end_date_yyyymmdd);
  if (!obligationMonth) throw new RangeError("missing obligation date");
  return {
    permitNumber: normalizePermit(row.tabc_permit_number),
    taxpayerNumber: entityTaxpayerNumber(row.taxpayer_number),
    obligationMonth,
    liquorReceipts: toMoney(row.liquor_receipts),
    wineReceipts: toMoney(row.wine_receipts),
    beerReceipts: toMoney(row.beer_receipts),
    coverChargeReceipts: toMoney(row.cover_charge_receipts),
    totalReceipts: toMoney(row.total_receipts),
  };
}

export function mapFranchiseRow(row: z.infer<typeof franchiseRowSchema>): FranchiseFields {
  const taxpayerNumber = entityTaxpayerNumber(row.taxpayer_number);
  if (!taxpayerNumber) throw new RangeError("not an entity taxpayer number");
  return {
    taxpayerNumber,
    organizationType: cleanText(row.taxpayer_organizational_type),
    sosFileNumber: cleanText(row.secretary_of_state_sos_or_coa_file_number),
    sosCharterDate: toDate(row.sos_charter_date),
    sosStatusCode: cleanText(row.sos_status_code),
    sosStatusDate: toDate(row.sos_status_date),
    naicsCode: cleanText(row._621111),
  };
}

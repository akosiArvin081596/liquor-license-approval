// Made-up SODA-shaped rows for the import tests. No real TABC row, name or address.

export type RawRow = Record<string, unknown>;

export function sodaDay(daysAgo: number, now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
  return `${d.toISOString().slice(0, 10)}T00:00:00.000`;
}

export function licenseRow(n: number, overrides: RawRow = {}): RawRow {
  const id = String(900000 + n);
  return {
    license_id: id,
    license_type: "MB",
    tier: "Retail",
    primary_status: "Active",
    license_status: "Active",
    original_issue_date: sodaDay(400),
    current_issued_date: sodaDay(40),
    expiration_date: sodaDay(-325),
    trade_name: `Sample Trade Co ${n}`,
    owner: `Example Owner ${n}`,
    address: `${n} Placeholder Rd`,
    city: "Sampleton",
    state: "TX",
    zip: "770019999",
    county: "Harris",
    mail_address: `PO Box ${n}`,
    mail_city: "Sampleton",
    mail_state: "TX",
    mail_zip: "77001",
    ...overrides,
  };
}

export function pendingRow(n: number, overrides: RawRow = {}): RawRow {
  return {
    application_id: String(800000 + n),
    license_type: "BG",
    applicationstatus: "Received",
    submission_date: sodaDay(5),
    trade_name: `Pending Sample Co ${n}`,
    owner: `Pending Example Owner ${n}`,
    address: `${n} Example Ave`,
    city: "Exampleville",
    state: "TX",
    zip: "77301",
    county: "Montgomery",
    ...overrides,
  };
}

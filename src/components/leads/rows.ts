import type { LicenseListRow } from "@/server/leads/licenses";
import type { PendingListRow } from "@/server/leads/pending";

import type { LeadRow } from "./lead-table";

export function licenseRow(row: LicenseListRow): LeadRow {
  return { ...row, date: row.originalIssueDate };
}

export function pendingRow(row: PendingListRow): LeadRow {
  return { ...row, date: row.submissionDate, status: row.applicationStatus };
}

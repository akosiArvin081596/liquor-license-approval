import type { LicenseListRow } from "@/server/leads/licenses";
import type { PendingListRow } from "@/server/leads/pending";

import type { LeadRow } from "./lead-table";

/** `back` is the list URL the row is shown on, so the detail view can return to it. */
export function licenseRow(row: LicenseListRow, back: string): LeadRow {
  return { ...row, date: row.originalIssueDate, href: `/search/license/${row.id}?back=${encodeURIComponent(back)}` };
}

export function pendingRow(row: PendingListRow, back: string): LeadRow {
  return {
    ...row,
    date: row.submissionDate,
    status: row.applicationStatus,
    href: `/search/application/${row.id}?back=${encodeURIComponent(back)}`,
  };
}

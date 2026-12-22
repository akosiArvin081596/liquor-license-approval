import { NEW_WINDOW_DAYS_DEFAULT } from "@/lib/domain";
import { isInWindow, newWindow } from "@/server/leads/window";

import { formatCalendarDate } from "../format";

import { DetailSection, orNotGiven, type Field } from "./section";
import type { LeadDetailData } from "./types";

export function WhenSection({ lead }: { lead: LeadDetailData }) {
  let fields: Field[];
  if (lead.kind === "license") {
    const r = lead.record;
    const isNew = isInWindow(r.originalIssueDate, newWindow(NEW_WINDOW_DAYS_DEFAULT, lead.now));
    fields = [
      {
        label: "Original issue date",
        value: formatCalendarDate(r.originalIssueDate),
        note: isNew ? `New: first issued in the last ${NEW_WINDOW_DAYS_DEFAULT} days` : undefined,
      },
      { label: "Current issued date", value: formatCalendarDate(r.currentIssuedDate) },
      { label: "Expiration date", value: formatCalendarDate(r.expirationDate) },
      {
        label: "Status",
        value: orNotGiven(r.licenseStatus ?? r.primaryStatus),
        note: r.secondaryStatus ? `Secondary status: ${r.secondaryStatus}` : undefined,
      },
      { label: "Status changed", value: formatCalendarDate(r.statusChangeDate) },
    ];
  } else {
    fields = [
      { label: "Submitted", value: formatCalendarDate(lead.record.submissionDate) },
      { label: "Application status", value: orNotGiven(lead.record.applicationStatus) },
    ];
  }
  return <DetailSection title="When" fields={fields} />;
}

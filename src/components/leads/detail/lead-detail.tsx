import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { LEAD_CATEGORY_LABELS, NEW_WINDOW_DAYS_DEFAULT } from "@/lib/domain";
import { isInWindow, newWindow } from "@/server/leads/window";

import { formatCalendarDate } from "../format";

import { OfficialFactsSection } from "./official-facts";
import { SourceSection } from "./source";
import type { LeadDetailData } from "./types";
import { WhatTheyHoldSection } from "./what-they-hold";
import { WhenSection } from "./when";
import { WhereSection } from "./where";
import { WhoSection } from "./who";

/**
 * The sections, in order: the Phase A rows of the "Lead detail view" table in docs/PLAN.md § 5.
 * Later phases add entries here; the routes don't change. Phase C sections are not listed until
 * their plan is built (no placeholders now).
 */
const SECTIONS: { key: string; Section: (props: { lead: LeadDetailData }) => React.ReactNode }[] = [
  { key: "who", Section: WhoSection },
  { key: "what-they-hold", Section: WhatTheyHoldSection },
  { key: "when", Section: WhenSection },
  { key: "where", Section: WhereSection },
  { key: "source", Section: SourceSection },
  // Phase C, C1a (docs/plans/C1a-official-facts.md): loads its own Comptroller data.
  { key: "official-facts", Section: OfficialFactsSection },
];

function HeaderBadges({ lead }: { lead: LeadDetailData }) {
  const r = lead.record;
  const status = lead.kind === "license" ? (lead.record.licenseStatus ?? lead.record.primaryStatus) : lead.record.applicationStatus;
  const isNew =
    lead.kind === "license" &&
    isInWindow(lead.record.originalIssueDate, newWindow(NEW_WINDOW_DAYS_DEFAULT, lead.now));
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant={r.category === "distributor" ? "cyan" : "violet"}>{LEAD_CATEGORY_LABELS[r.category]}</Badge>
      <Badge variant="outline" className="font-mono">
        {r.licenseType}
      </Badge>
      {status ? <Badge variant="secondary">{status}</Badge> : null}
      {isNew && lead.kind === "license" ? (
        <Badge variant="default">New · first issued {formatCalendarDate(lead.record.originalIssueDate)}</Badge>
      ) : null}
    </div>
  );
}

export function LeadDetail({ lead, back }: { lead: LeadDetailData; back: string }) {
  return (
    <article className="space-y-6">
      <Link
        href={back}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Back to results
      </Link>
      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-300">
          {lead.kind === "license" ? "License" : "Pending application"}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{lead.record.tradeName ?? "No trade name given"}</h1>
        <HeaderBadges lead={lead} />
      </header>
      <div className="grid gap-6 lg:grid-cols-2">
        {SECTIONS.map(({ key, Section }) => (
          <Section key={key} lead={lead} />
        ))}
      </div>
    </article>
  );
}

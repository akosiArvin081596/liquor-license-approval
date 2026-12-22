import type { Metadata } from "next";
import Link from "next/link";

import { CountySwitch } from "@/components/leads/county-switch";
import { NoImportYet } from "@/components/leads/empty-state";
import { formatCalendarDate } from "@/components/leads/format";
import { Results } from "@/components/leads/results";
import { licenseRow } from "@/components/leads/rows";
import { SourceLine } from "@/components/leads/source-line";
import { PageHeader } from "@/components/shell/page-header";
import { prisma } from "@/lib/db";
import { NEW_WINDOW_DAYS_DEFAULT } from "@/lib/domain";
import { requirePageUser } from "@/lib/page-guards";
import { getSourceAsOf } from "@/server/leads/as-of";
import { searchLicenses } from "@/server/leads/licenses";
import { parseLeadSearch, searchHref, type ListSearch, type RawSearchParams } from "@/server/leads/search-params";
import { newWindow } from "@/server/leads/window";

export const metadata: Metadata = { title: "New approvals" };

export default async function NewApprovalsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePageUser();
  const raw = await searchParams;
  const statewide = raw.county === "statewide";
  // Only the scope and the page come from the URL here; the other filters live on Search.
  const parsed = parseLeadSearch({ page: raw.page });
  const search: ListSearch = {
    county: statewide ? "statewide" : "focus",
    windowDays: NEW_WINDOW_DAYS_DEFAULT,
    page: parsed.ok ? parsed.search.page : 1,
  };
  const now = new Date();
  const window = newWindow(search.windowDays, now);
  const asOf = await getSourceAsOf(prisma, "tabc_licenses");

  return (
    <>
      <PageHeader
        title="New approvals"
        description={`Licenses TABC first issued from ${formatCalendarDate(window.start)} to ${formatCalendarDate(window.end)} (the last ${search.windowDays} days, Texas time). Renewals are not included.`}
      />
      <CountySwitch statewide={statewide} />
      {asOf ? (
        <div className="space-y-4">
          <SourceLine asOf={asOf} />
          <Results
            title="New licenses"
            summary={`${statewide ? "Statewide; distributors first, then Harris and Montgomery" : "Harris and Montgomery; distributors first"}, then newest first.`}
            result={await listLicenses(search, now)}
            path="/"
            search={search}
            dateLabel="First issued"
          />
          <p className="text-sm text-muted-foreground">
            Search by ZIP, city, name, category or another window on <Link className="text-primary underline-offset-4 hover:underline" href="/search">Search</Link>.
          </p>
        </div>
      ) : (
        <NoImportYet />
      )}
    </>
  );
}

async function listLicenses(search: ListSearch, now: Date) {
  const result = await searchLicenses(prisma, search, now);
  return { ...result, rows: result.rows.map((row) => licenseRow(row, searchHref("/", search))) };
}

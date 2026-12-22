import type { Metadata } from "next";

import { NoImportYet } from "@/components/leads/empty-state";
import { LeadFilters, filterValues } from "@/components/leads/lead-filters";
import { Results } from "@/components/leads/results";
import { pendingRow } from "@/components/leads/rows";
import { SourceLine } from "@/components/leads/source-line";
import { PageHeader } from "@/components/shell/page-header";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page-guards";
import { getSourceAsOf } from "@/server/leads/as-of";
import { pendingCounties, searchPending } from "@/server/leads/pending";
import { parseLeadSearch, searchHref, type ListSearch, type RawSearchParams } from "@/server/leads/search-params";

export const metadata: Metadata = { title: "Pending applications" };

export default async function PendingPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePageUser();
  // Pending applications have no window (plan A5), so a window in the URL is ignored.
  const parsed = parseLeadSearch({ ...(await searchParams), windowDays: undefined });
  const [asOf, counties] = await Promise.all([getSourceAsOf(prisma, "tabc_pending"), pendingCounties(prisma)]);

  return (
    <>
      <PageHeader
        title="Pending applications"
        description="New original applications TABC has received or is reviewing, not yet approved."
      />
      <LeadFilters
        action="/pending"
        counties={counties}
        values={filterValues(parsed)}
        errors={parsed.ok ? {} : parsed.errors}
        showWindow={false}
      />
      {!asOf ? (
        <NoImportYet />
      ) : parsed.ok ? (
        <div className="space-y-4">
          <SourceLine asOf={asOf} />
          <Results
            title="Pending applications"
            summary="Distributors first, then newest submission first. Pending applications have no license number yet."
            result={await listPending(parsed.search)}
            path="/pending"
            search={{ ...parsed.search, windowDays: undefined }}
            dateLabel="Submitted"
            showStatus
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Fix the highlighted filters to see results.</p>
      )}
    </>
  );
}

async function listPending(search: ListSearch) {
  const result = await searchPending(prisma, search);
  return { ...result, rows: result.rows.map((row) => pendingRow(row, searchHref("/pending", { ...search, windowDays: undefined }))) };
}

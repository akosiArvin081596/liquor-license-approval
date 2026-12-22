import type { Metadata } from "next";

import { NoImportYet } from "@/components/leads/empty-state";
import { LeadFilters, filterValues } from "@/components/leads/lead-filters";
import { Results } from "@/components/leads/results";
import { licenseRow } from "@/components/leads/rows";
import { SourceLine } from "@/components/leads/source-line";
import { PageHeader } from "@/components/shell/page-header";
import { prisma } from "@/lib/db";
import { LEAD_CATEGORY_LABELS } from "@/lib/domain";
import { requirePageUser } from "@/lib/page-guards";
import { getSourceAsOf } from "@/server/leads/as-of";
import { licenseCounties, searchLicenses } from "@/server/leads/licenses";
import { parseLeadSearch, searchHref, type ListSearch, type RawSearchParams } from "@/server/leads/search-params";

export const metadata: Metadata = { title: "Search" };

function describeSearch(search: ListSearch): string {
  const county = search.county.toLowerCase();
  const parts = [
    county === "focus" ? "Harris and Montgomery" : county === "statewide" ? "Statewide" : `${search.county} County`,
    `last ${search.windowDays} days`,
  ];
  if (search.categories?.length) parts.push(search.categories.map((c) => LEAD_CATEGORY_LABELS[c]).join(", "));
  if (search.zip5) parts.push(`ZIP ${search.zip5}`);
  if (search.city) parts.push(`city "${search.city}"`);
  if (search.name) parts.push(`name "${search.name}"`);
  return `${parts.join(" · ")} · distributors first, then newest`;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePageUser();
  const parsed = parseLeadSearch(await searchParams);
  const [asOf, counties] = await Promise.all([getSourceAsOf(prisma, "tabc_licenses"), licenseCounties(prisma)]);

  return (
    <>
      <PageHeader title="Search" description="Find newly licensed businesses by ZIP code, city, name, county, category and window." />
      <LeadFilters action="/search" counties={counties} values={filterValues(parsed)} errors={parsed.ok ? {} : parsed.errors} />
      {!asOf ? (
        <NoImportYet />
      ) : parsed.ok ? (
        <div className="space-y-4">
          <SourceLine asOf={asOf} />
          <Results
            title="Results"
            summary={describeSearch(parsed.search)}
            result={await listLicenses(parsed.search)}
            path="/search"
            search={parsed.search}
            dateLabel="First issued"
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Fix the highlighted filters to see results.</p>
      )}
    </>
  );
}

async function listLicenses(search: ListSearch) {
  const result = await searchLicenses(prisma, search, new Date());
  return { ...result, rows: result.rows.map((row) => licenseRow(row, searchHref("/search", search))) };
}

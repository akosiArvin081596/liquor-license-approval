import { Card, CardContent } from "@/components/ui/card";
import type { Paged } from "@/server/leads/filters";
import type { ListSearch } from "@/server/leads/search-params";

import { EmptyState } from "./empty-state";
import { LeadTable, type LeadRow } from "./lead-table";
import { Pagination } from "./pagination";

/** A results card: heading, the grouped list (or "No matches"), and paging. */
export function Results({
  title,
  summary,
  result,
  path,
  search,
  dateLabel,
  showStatus,
}: {
  title: string;
  summary: string;
  result: Paged<LeadRow>;
  path: string;
  search: Partial<ListSearch> & { page: number };
  dateLabel: string;
  showStatus?: boolean;
}) {
  if (result.total === 0) {
    return <EmptyState title="No matches">Nothing in TABC&apos;s data matches these filters. Try a wider window or statewide.</EmptyState>;
  }
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div>
          <h2 className="font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{summary}</p>
        </div>
        <LeadTable rows={result.rows} caption={title} dateLabel={dateLabel} showStatus={showStatus} />
        <Pagination path={path} search={search} total={result.total} pageCount={result.pageCount} />
      </CardContent>
    </Card>
  );
}

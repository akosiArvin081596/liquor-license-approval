import { Star } from "lucide-react";
import Link from "next/link";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { LEAD_CATEGORY_LABELS, type LeadCategory } from "@/lib/domain";

import { formatCalendarDate } from "./format";
import { licenseTypeLabel } from "./license-type-labels";

/** One list row, the same shape for licences and pending applications. */
export type LeadRow = {
  id: string;
  tradeName: string | null;
  owner: string | null;
  category: LeadCategory;
  licenseType: string;
  city: string | null;
  zip5: string | null;
  county: string | null;
  date: Date | null;
  status?: string;
  /** The detail view, carrying the list URL as `back`. */
  href: string;
};

const CATEGORY_BADGE: Record<LeadCategory, BadgeProps["variant"]> = {
  distributor: "cyan",
  bar: "violet",
  restaurant: "amber",
  package_store: "success",
  other: "secondary",
};

function CategoryBadge({ category }: { category: LeadCategory }) {
  return (
    <Badge variant={CATEGORY_BADGE[category]} className="whitespace-nowrap">
      {LEAD_CATEGORY_LABELS[category]}
    </Badge>
  );
}

function LicenseType({ code }: { code: string }) {
  const label = licenseTypeLabel(code);
  return (
    <span>
      <span className="font-mono text-xs font-semibold">{code}</span>
      {label ? <span className="ml-2 text-muted-foreground">{label}</span> : null}
    </span>
  );
}

// On a card, the link's ::after covers the whole card, so a tap anywhere opens the record.
function Names({ row, stretch = false }: { row: LeadRow; stretch?: boolean }) {
  return (
    <div>
      <Link
        href={row.href}
        className={cn(
          "font-medium text-foreground underline-offset-4 hover:text-primary hover:underline",
          stretch && "after:absolute after:inset-0 after:rounded-xl after:content-['']",
        )}
      >
        {row.tradeName ?? "No trade name given"}
      </Link>
      {row.owner ? <div className="text-xs text-muted-foreground">{row.owner}</div> : null}
    </div>
  );
}

type Group = { key: string; title: string; note?: string; rows: LeadRow[] };

function groupRows(rows: LeadRow[]): Group[] {
  const distributors = rows.filter((r) => r.category === "distributor");
  const rest = rows.filter((r) => r.category !== "distributor");
  return [
    { key: "distributors", title: "Distributors", note: "Priority leads", rows: distributors },
    { key: "rest", title: "Bars, restaurants, package stores and other", rows: rest },
  ].filter((g) => g.rows.length > 0);
}

function GroupHeading({ group }: { group: Group }) {
  const priority = group.key === "distributors";
  return (
    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
      {priority ? <Star aria-hidden className="h-3.5 w-3.5 fill-cyan-300 text-cyan-300" /> : null}
      <span className={priority ? "text-cyan-300" : "text-violet-300"}>
        {group.title} · {group.rows.length}
      </span>
      {group.note ? <span className="font-normal normal-case tracking-normal text-muted-foreground">{group.note}</span> : null}
    </span>
  );
}

/** A table from `md` up, stacked cards below it (390 px phones). Each row links to its detail view. */
export function LeadTable({
  rows,
  caption,
  dateLabel,
  showStatus = false,
}: {
  rows: LeadRow[];
  caption: string;
  dateLabel: string;
  showStatus?: boolean;
}) {
  const groups = groupRows(rows);
  const columns = showStatus ? 8 : 7;
  return (
    <>
      <div className="hidden md:block">
        <Table aria-label={caption}>
          <TableHeader>
            <TableRow>
              <TableHead>Trade name and owner</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>License type</TableHead>
              <TableHead>City</TableHead>
              <TableHead>ZIP</TableHead>
              <TableHead>County</TableHead>
              <TableHead>{dateLabel}</TableHead>
              {showStatus ? <TableHead>Status</TableHead> : null}
            </TableRow>
          </TableHeader>
          {groups.map((group) => (
            <TableBody key={group.key}>
              <TableRow className="bg-white/[0.02] hover:bg-white/[0.02]">
                <TableCell colSpan={columns}>
                  <GroupHeading group={group} />
                </TableCell>
              </TableRow>
              {group.rows.map((row) => (
                <TableRow key={row.id} data-testid="lead-row">
                  <TableCell>
                    <Names row={row} />
                  </TableCell>
                  <TableCell>
                    <CategoryBadge category={row.category} />
                  </TableCell>
                  <TableCell>
                    <LicenseType code={row.licenseType} />
                  </TableCell>
                  <TableCell>{row.city ?? "—"}</TableCell>
                  <TableCell>{row.zip5 ?? "—"}</TableCell>
                  <TableCell>{row.county ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatCalendarDate(row.date)}</TableCell>
                  {showStatus ? (
                    <TableCell>
                      <Badge variant="secondary" className="whitespace-nowrap">{row.status}</Badge>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          ))}
        </Table>
      </div>

      <div className="space-y-5 md:hidden">
        {groups.map((group) => (
          <section key={group.key} className="space-y-3" aria-label={group.title}>
            <GroupHeading group={group} />
            {group.rows.map((row) => (
              <article
                key={row.id}
                data-testid="lead-card"
                className="relative space-y-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <Names row={row} stretch />
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatCalendarDate(row.date)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={row.category} />
                  <span className="font-mono text-xs font-semibold">{row.licenseType}</span>
                  {showStatus && row.status ? <Badge variant="secondary" className="whitespace-nowrap">{row.status}</Badge> : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  {[row.city, row.zip5, row.county ? `${row.county} County` : null].filter(Boolean).join(" · ")}
                </p>
              </article>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

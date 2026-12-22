import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { PAGE_SIZE } from "@/server/leads/filters";
import { searchHref, type ListSearch } from "@/server/leads/search-params";

export function Pagination({
  path,
  search,
  total,
  pageCount,
}: {
  path: string;
  search: Partial<ListSearch> & { page: number };
  total: number;
  pageCount: number;
}) {
  const first = (search.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(search.page * PAGE_SIZE, total);
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>
        {total === 0 ? "No results" : `Showing ${first}–${last} of ${total}`}
      </span>
      {pageCount > 1 ? (
        <span className="flex gap-2">
          {search.page > 1 ? (
            <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={searchHref(path, { ...search, page: search.page - 1 })}>
              Previous
            </Link>
          ) : null}
          {search.page < pageCount ? (
            <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={searchHref(path, { ...search, page: search.page + 1 })}>
              Next
            </Link>
          ) : null}
        </span>
      ) : null}
    </nav>
  );
}

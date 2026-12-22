import type { Prisma } from "@/lib/db";

import {
  countyScope,
  countyWhere,
  pageAcrossGroups,
  priorityGroups,
  textAndCategoryWhere,
  type Paged,
} from "./filters";
import type { LeadsDb } from "./leads-db";
import type { ListSearch } from "./search-params";
import { newWindow } from "./window";

// Only what the list shows. The schema has no phone or email column, and none is read here.
const licenseListSelect = {
  id: true,
  licenseId: true,
  licenseType: true,
  category: true,
  tradeName: true,
  owner: true,
  city: true,
  zip5: true,
  county: true,
  originalIssueDate: true,
} satisfies Prisma.LicenseSelect;

export type LicenseListRow = Prisma.LicenseGetPayload<{ select: typeof licenseListSelect }>;

/** New licences for a search: in the window, not removed from the source, in priority order. */
export async function searchLicenses(db: LeadsDb, search: ListSearch, now: Date): Promise<Paged<LicenseListRow>> {
  const scope = countyScope(search.county);
  const window = newWindow(search.windowDays, now);
  const base: Prisma.LicenseWhereInput[] = [
    { removedFromSourceAt: null },
    { originalIssueDate: { gte: window.start, lte: window.end } },
    countyWhere(scope),
    ...textAndCategoryWhere(search),
  ];
  const orderBy: Prisma.LicenseOrderByWithRelationInput[] = [{ originalIssueDate: "desc" }, { id: "asc" }];

  return pageAcrossGroups(
    priorityGroups(scope).map((group) => {
      const where = { AND: [...base, group] };
      return {
        count: () => db.license.count({ where }),
        fetch: (skip: number, take: number) =>
          db.license.findMany({ where, orderBy, skip, take, select: licenseListSelect }),
      };
    }),
    search.page,
  );
}

/** County names present in the current licence rows, for the county filter. */
export async function licenseCounties(db: LeadsDb): Promise<string[]> {
  const groups = await db.license.groupBy({
    by: ["county"],
    where: { removedFromSourceAt: null, county: { not: null } },
    orderBy: { county: "asc" },
  });
  return groups.flatMap((g) => (g.county ? [g.county] : []));
}

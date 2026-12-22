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

const pendingListSelect = {
  id: true,
  applicationId: true,
  licenseType: true,
  category: true,
  applicationStatus: true,
  tradeName: true,
  owner: true,
  city: true,
  zip5: true,
  county: true,
  submissionDate: true,
} satisfies Prisma.PendingApplicationSelect;

export type PendingListRow = Prisma.PendingApplicationGetPayload<{ select: typeof pendingListSelect }>;

/** Pending applications for a search. No window: a pending application is listed whatever its age (plan A5). */
export async function searchPending(
  db: LeadsDb,
  search: Omit<ListSearch, "windowDays">,
): Promise<Paged<PendingListRow>> {
  const scope = countyScope(search.county);
  const base: Prisma.PendingApplicationWhereInput[] = [
    { removedFromSourceAt: null },
    countyWhere(scope),
    ...textAndCategoryWhere(search),
  ];
  const orderBy: Prisma.PendingApplicationOrderByWithRelationInput[] = [
    { submissionDate: { sort: "desc", nulls: "last" } },
    { id: "asc" },
  ];

  return pageAcrossGroups(
    priorityGroups(scope).map((group) => {
      const where = { AND: [...base, group] };
      return {
        count: () => db.pendingApplication.count({ where }),
        fetch: (skip: number, take: number) =>
          db.pendingApplication.findMany({ where, orderBy, skip, take, select: pendingListSelect }),
      };
    }),
    search.page,
  );
}

export async function pendingCounties(db: LeadsDb): Promise<string[]> {
  const groups = await db.pendingApplication.groupBy({
    by: ["county"],
    where: { removedFromSourceAt: null, county: { not: null } },
    orderBy: { county: "asc" },
  });
  return groups.flatMap((g) => (g.county ? [g.county] : []));
}

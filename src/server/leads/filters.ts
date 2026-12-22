import type { Prisma } from "@/lib/db";
import { FOCUS_COUNTIES, type LeadCategory } from "@/lib/domain";

import type { ListSearch } from "./search-params";

// Filter pieces shared by the licence and pending queries. Both models name these
// columns the same, so each piece is a plain object Prisma accepts for either.

export const PAGE_SIZE = 50;

/** A where clause valid for both License and PendingApplication. */
export type SharedWhere = Prisma.LicenseWhereInput & Prisma.PendingApplicationWhereInput;

export type CountyScope = { kind: "focus" } | { kind: "statewide" } | { kind: "county"; name: string };

export function countyScope(county: string): CountyScope {
  const value = county.trim();
  if (value.toLowerCase() === "focus") return { kind: "focus" };
  if (value.toLowerCase() === "statewide") return { kind: "statewide" };
  return { kind: "county", name: value };
}

const insensitive = "insensitive" as const;

export const inFocusCounties: SharedWhere = {
  OR: FOCUS_COUNTIES.map((name) => ({ county: { equals: name, mode: insensitive } })),
};

// A plain NOT would also drop rows with no county (SQL NOT NULL is not true), so keep them explicitly.
export const outsideFocusCounties: SharedWhere = {
  OR: [{ county: null }, { NOT: inFocusCounties }],
};

export function countyWhere(scope: CountyScope): SharedWhere {
  if (scope.kind === "focus") return inFocusCounties;
  if (scope.kind === "county") return { county: { equals: scope.name, mode: insensitive } };
  return {};
}

/**
 * Prisma passes `contains` text into ILIKE as is, so `%` and `_` would act as wildcards
 * (licenses.test.ts proves it). Escape them, and the backslash, Postgres's default LIKE escape.
 */
export function likeText(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

/** Category, ZIP, city and name filters, the same for licences and pending applications. */
export function textAndCategoryWhere(search: Pick<ListSearch, "categories" | "zip5" | "city" | "name">): SharedWhere[] {
  const and: SharedWhere[] = [];
  if (search.categories && search.categories.length > 0) and.push({ category: { in: search.categories } });
  if (search.zip5) and.push({ zip5: search.zip5 });
  if (search.city) and.push({ city: { contains: likeText(search.city), mode: insensitive } });
  if (search.name) {
    const name = likeText(search.name);
    and.push({
      OR: [
        { tradeName: { contains: name, mode: insensitive } },
        { owner: { contains: name, mode: insensitive } },
      ],
    });
  }
  return and;
}

const DISTRIBUTOR: LeadCategory = "distributor";

/**
 * The priority groups, in display order; each is sorted newest first by its caller.
 * Distributors first; on statewide, Harris and Montgomery next within each (Arvin, Q3, 2026-12-22).
 */
export function priorityGroups(scope: CountyScope): SharedWhere[] {
  const categoryGroups: SharedWhere[] = [{ category: DISTRIBUTOR }, { category: { not: DISTRIBUTOR } }];
  if (scope.kind !== "statewide") return categoryGroups;
  return categoryGroups.flatMap((group) => [
    { AND: [group, inFocusCounties] },
    { AND: [group, outsideFocusCounties] },
  ]);
}

export type Paged<T> = { rows: T[]; total: number; page: number; pageCount: number };

type Group<T> = { count: () => Promise<number>; fetch: (skip: number, take: number) => Promise<T[]> };

/** One page across ordered groups: counts each group, then reads only the slices the page covers. */
export async function pageAcrossGroups<T>(groups: Group<T>[], page: number): Promise<Paged<T>> {
  const counts = await Promise.all(groups.map((group) => group.count()));
  const total = counts.reduce((sum, n) => sum + n, 0);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  let skip = (page - 1) * PAGE_SIZE;
  let take = PAGE_SIZE;
  const slices: Promise<T[]>[] = [];
  groups.forEach((group, i) => {
    if (take === 0) return;
    if (skip >= counts[i]) {
      skip -= counts[i];
      return;
    }
    const n = Math.min(take, counts[i] - skip);
    slices.push(group.fetch(skip, n));
    take -= n;
    skip = 0;
  });
  return { rows: (await Promise.all(slices)).flat(), total, page, pageCount };
}

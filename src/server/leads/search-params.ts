import { z } from "zod";

import { leadSearchSchema, NEW_WINDOW_DAYS_DEFAULT } from "@/lib/domain";

/** The C0 search plus a page number; `domain.ts` stays as the contract defines it. */
export const listSearchSchema = leadSearchSchema.extend({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type ListSearch = z.infer<typeof listSearchSchema>;

export type RawSearchParams = Record<string, string | string[] | undefined>;
export type SearchField = keyof ListSearch;
export type FieldErrors = Partial<Record<SearchField, string>>;

export type ParsedSearch =
  | { ok: true; search: ListSearch }
  | { ok: false; errors: FieldErrors; values: Partial<Record<SearchField, string | string[]>> };

const SCALAR_FIELDS = ["county", "windowDays", "zip5", "city", "name", "page"] as const;

function first(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  // An empty form field means "no filter", not an invalid one.
  return v === undefined || v.trim() === "" ? undefined : v;
}

/** URL search params to a validated search. An invalid search never reaches a query. */
export function parseLeadSearch(raw: RawSearchParams): ParsedSearch {
  const input: Record<string, string | string[]> = {};
  for (const field of SCALAR_FIELDS) {
    const value = first(raw[field]);
    if (value !== undefined) input[field] = value;
  }
  const categories = ([] as string[]).concat(raw.categories ?? []).filter((c) => c.trim() !== "");
  if (categories.length > 0) input.categories = categories;

  const result = listSearchSchema.safeParse(input);
  if (result.success) return { ok: true, search: result.data };

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as SearchField | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors, values: input };
}

/** The list URL for a search, keeping only non-default values so links stay short. */
export function searchHref(path: string, search: Partial<ListSearch>): string {
  const params = new URLSearchParams();
  if (search.county && search.county !== "focus") params.set("county", search.county);
  if (search.windowDays !== undefined && search.windowDays !== NEW_WINDOW_DAYS_DEFAULT) params.set("windowDays", String(search.windowDays));
  for (const category of search.categories ?? []) params.append("categories", category);
  if (search.zip5) params.set("zip5", search.zip5);
  if (search.city) params.set("city", search.city);
  if (search.name) params.set("name", search.name);
  if (search.page && search.page > 1) params.set("page", String(search.page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

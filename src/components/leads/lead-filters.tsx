import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { LEAD_CATEGORIES, LEAD_CATEGORY_LABELS, NEW_WINDOW_DAYS_DEFAULT } from "@/lib/domain";
import type { FieldErrors, ListSearch, ParsedSearch } from "@/server/leads/search-params";

const WINDOW_OPTIONS = [7, 30, 90, 180, 365];

export type FilterValues = {
  county: string;
  windowDays: string;
  categories: string[];
  zip5: string;
  city: string;
  name: string;
};

/** What the form shows: the validated search, or what was typed when it was refused. */
export function filterValues(parsed: ParsedSearch): FilterValues {
  if (parsed.ok) return fromSearch(parsed.search);
  const v = parsed.values;
  const text = (x: string | string[] | undefined) => (Array.isArray(x) ? (x[0] ?? "") : (x ?? ""));
  return {
    county: text(v.county) || "focus",
    windowDays: text(v.windowDays) || String(NEW_WINDOW_DAYS_DEFAULT),
    categories: ([] as string[]).concat(v.categories ?? []),
    zip5: text(v.zip5),
    city: text(v.city),
    name: text(v.name),
  };
}

function fromSearch(search: ListSearch): FilterValues {
  return {
    county: search.county,
    windowDays: String(search.windowDays),
    categories: search.categories ?? [],
    zip5: search.zip5 ?? "",
    city: search.city ?? "",
    name: search.name ?? "",
  };
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-xs text-red-300">
      {message}
    </p>
  ) : null;
}

/** A plain GET form: the filters live in the URL, and the server validates every request. */
export function LeadFilters({
  action,
  counties,
  values,
  errors = {},
  showWindow = true,
}: {
  action: string;
  counties: string[];
  values: FilterValues;
  errors?: FieldErrors;
  showWindow?: boolean;
}) {
  const scope = values.county.toLowerCase();
  const countyOptions = counties.includes(values.county) || scope === "focus" || scope === "statewide"
    ? counties
    : [values.county, ...counties];
  const windowOptions = WINDOW_OPTIONS.map(String).includes(values.windowDays)
    ? WINDOW_OPTIONS.map(String)
    : [values.windowDays, ...WINDOW_OPTIONS.map(String)];

  return (
    <Card className="mb-6">
      <CardContent className="p-5">
        <form action={action} method="get" role="search" aria-label="Filters" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="filter-zip5">ZIP code</Label>
              <Input
                id="filter-zip5"
                name="zip5"
                inputMode="numeric"
                autoComplete="off"
                placeholder="e.g. 77002"
                defaultValue={values.zip5}
                aria-invalid={errors.zip5 ? true : undefined}
                aria-describedby={errors.zip5 ? "filter-zip5-error" : undefined}
              />
              <FieldError id="filter-zip5-error" message={errors.zip5} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-city">City</Label>
              <Input
                id="filter-city"
                name="city"
                autoComplete="off"
                placeholder="e.g. Conroe"
                defaultValue={values.city}
                aria-invalid={errors.city ? true : undefined}
                aria-describedby={errors.city ? "filter-city-error" : undefined}
              />
              <FieldError id="filter-city-error" message={errors.city} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-name">Trade name or owner</Label>
              <Input
                id="filter-name"
                name="name"
                autoComplete="off"
                defaultValue={values.name}
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? "filter-name-error" : undefined}
              />
              <FieldError id="filter-name-error" message={errors.name} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-county">County</Label>
              <Select id="filter-county" name="county" defaultValue={values.county}>
                <option value="focus">Harris and Montgomery</option>
                <option value="statewide">Statewide</option>
                {countyOptions.map((county) => (
                  <option key={county} value={county}>
                    {county}
                  </option>
                ))}
              </Select>
              <FieldError id="filter-county-error" message={errors.county} />
            </div>
            {showWindow ? (
              <div className="space-y-1.5">
                <Label htmlFor="filter-window">First issued in the last</Label>
                <Select
                  id="filter-window"
                  name="windowDays"
                  defaultValue={values.windowDays}
                  aria-describedby={errors.windowDays ? "filter-window-error" : undefined}
                >
                  {windowOptions.map((days) => (
                    <option key={days} value={days}>
                      {days} days
                    </option>
                  ))}
                </Select>
                <FieldError id="filter-window-error" message={errors.windowDays} />
              </div>
            ) : null}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Category</legend>
            <div className="flex flex-wrap gap-2">
              {LEAD_CATEGORIES.map((category) => (
                <label
                  key={category}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm has-[:checked]:border-primary/50 has-[:checked]:bg-primary/15"
                >
                  <input
                    type="checkbox"
                    name="categories"
                    value={category}
                    defaultChecked={values.categories.includes(category)}
                    className="accent-violet-500"
                  />
                  {LEAD_CATEGORY_LABELS[category]}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">None ticked means every category.</p>
            <FieldError id="filter-categories-error" message={errors.categories} />
          </fieldset>

          <div className="flex flex-wrap gap-2">
            <Button type="submit">Search</Button>
            <Link className={buttonVariants({ variant: "ghost" })} href={action}>
              Clear filters
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

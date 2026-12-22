import { describe, expect, it } from "vitest";

import { parseLeadSearch, searchHref } from "./search-params";

describe("search params from the URL", () => {
  it("an empty URL gives the defaults: focus counties, 30 days, page 1", () => {
    expect(parseLeadSearch({})).toEqual({ ok: true, search: { county: "focus", windowDays: 30, page: 1 } });
  });

  it("empty form fields mean no filter", () => {
    const parsed = parseLeadSearch({ zip5: "", city: " ", name: "", categories: [""] });
    expect(parsed).toEqual({ ok: true, search: { county: "focus", windowDays: 30, page: 1 } });
  });

  it("reads repeated categories and the other filters", () => {
    const parsed = parseLeadSearch({
      county: "statewide",
      windowDays: "90",
      categories: ["distributor", "bar"],
      zip5: "77002",
      city: "Houston",
      name: "Example",
      page: "2",
    });
    expect(parsed).toEqual({
      ok: true,
      search: {
        county: "statewide",
        windowDays: 90,
        categories: ["distributor", "bar"],
        zip5: "77002",
        city: "Houston",
        name: "Example",
        page: 2,
      },
    });
  });

  it("a 4-digit ZIP, a window of 0 or 366, a 101-character name and an unknown category are field errors", () => {
    const parsed = parseLeadSearch({ zip5: "7700", windowDays: "0", name: "n".repeat(101), categories: "brewery" });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(Object.keys(parsed.errors).sort()).toEqual(["categories", "name", "windowDays", "zip5"]);
    expect(parsed.errors.zip5).toBe("Enter a 5-digit ZIP");
    expect(parseLeadSearch({ windowDays: "366" }).ok).toBe(false);
  });

  it("list links keep only non-default values", () => {
    expect(searchHref("/search", { county: "focus", windowDays: 30, page: 1 })).toBe("/search");
    expect(
      searchHref("/search", { county: "statewide", windowDays: 7, categories: ["bar"], zip5: "77002", page: 3 }),
    ).toBe("/search?county=statewide&windowDays=7&categories=bar&zip5=77002&page=3");
  });
});

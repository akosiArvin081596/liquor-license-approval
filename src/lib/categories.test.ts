import { describe, expect, it } from "vitest";

import { categorize } from "@/lib/categories";

// One case per mapping rule in docs/PLAN.md § 2 (T2 plan § 7).
describe("categorize", () => {
  it.each(["BB", "BC", "W", "X"])("%s is a distributor", (licenseType) => {
    expect(categorize({ licenseType, tier: "Distribution" })).toBe("distributor");
    expect(categorize({ licenseType })).toBe("distributor");
  });

  it("an unlisted code with tier Distribution is a distributor", () => {
    expect(categorize({ licenseType: "ZZ", tier: "Distribution" })).toBe("distributor");
    expect(categorize({ licenseType: "ZZ", tier: " distribution " })).toBe("distributor");
  });

  it.each(["MB", "BG"])("%s with the FB certificate is a restaurant", (licenseType) => {
    expect(categorize({ licenseType, tier: "Retail", foodAndBeverage: true })).toBe("restaurant");
  });

  it.each(["MB", "BG"])("%s without the FB certificate is a bar", (licenseType) => {
    expect(categorize({ licenseType, tier: "Retail", foodAndBeverage: false })).toBe("bar");
    expect(categorize({ licenseType })).toBe("bar");
  });

  it("BE with the FB certificate stays a bar", () => {
    expect(categorize({ licenseType: "BE", foodAndBeverage: true })).toBe("bar");
  });

  it.each(["BE", "N", "NB", "NE"])("%s is a bar", (licenseType) => {
    expect(categorize({ licenseType })).toBe("bar");
  });

  it.each(["P", "Q", "BQ", "BF"])("%s is a package store", (licenseType) => {
    expect(categorize({ licenseType })).toBe("package_store");
  });

  it.each(["NT", "G", "FB", "LH", "J/JD", "ZZ"])("%s is other", (licenseType) => {
    expect(categorize({ licenseType, tier: "Retail" })).toBe("other");
  });

  it("an empty or missing code is other, never dropped", () => {
    expect(categorize({ licenseType: "" })).toBe("other");
    expect(categorize({ licenseType: null })).toBe("other");
    expect(categorize({ licenseType: undefined })).toBe("other");
  });

  it("codes are trimmed and upper-cased first", () => {
    expect(categorize({ licenseType: " mb ", foodAndBeverage: true })).toBe("restaurant");
    expect(categorize({ licenseType: "bq" })).toBe("package_store");
  });
});

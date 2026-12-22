import { describe, expect, it } from "vitest";

import {
  ImportDataset as DbImportDataset,
  ImportStatus as DbImportStatus,
  LeadCategory as DbLeadCategory,
} from "@/generated/prisma/enums";
import {
  IMPORT_DATASETS,
  IMPORT_STATUSES,
  LEAD_CATEGORIES,
  LEAD_CATEGORY_LABELS,
  NEW_WINDOW_DAYS_DEFAULT,
  NEW_WINDOW_DAYS_MAX,
  ROLES,
  leadSearchSchema,
} from "@/lib/domain";

describe("domain enums match the database enums", () => {
  it("lead categories, import datasets and import statuses are identical sets", () => {
    expect([...LEAD_CATEGORIES].sort()).toEqual(Object.values(DbLeadCategory).sort());
    expect([...IMPORT_DATASETS].sort()).toEqual(Object.values(DbImportDataset).sort());
    expect([...IMPORT_STATUSES].sort()).toEqual(Object.values(DbImportStatus).sort());
  });

  it("distributors come first, and every category has a label", () => {
    expect(LEAD_CATEGORIES[0]).toBe("distributor");
    for (const c of LEAD_CATEGORIES) expect(LEAD_CATEGORY_LABELS[c]).toBeTruthy();
  });

  it("roles are admin and staff only", () => {
    expect([...ROLES]).toEqual(["admin", "staff"]);
  });
});

describe("leadSearchSchema", () => {
  it("fills the defaults: focus counties, the 30-day window", () => {
    const parsed = leadSearchSchema.parse({});
    expect(parsed.county).toBe("focus");
    expect(parsed.windowDays).toBe(NEW_WINDOW_DAYS_DEFAULT);
    expect(NEW_WINDOW_DAYS_DEFAULT).toBe(30);
  });

  it("accepts a full, valid search", () => {
    const parsed = leadSearchSchema.parse({
      county: "statewide",
      windowDays: "90",
      categories: ["distributor", "bar"],
      zip5: "77002",
      city: "Houston",
      name: "Example Cellars",
    });
    expect(parsed).toMatchObject({ county: "statewide", windowDays: 90, zip5: "77002" });
  });

  it("refuses a 4-digit ZIP, a window of 0 or past the cap, and a 101-character name", () => {
    expect(leadSearchSchema.safeParse({ zip5: "7700" }).success).toBe(false);
    expect(leadSearchSchema.safeParse({ windowDays: 0 }).success).toBe(false);
    expect(leadSearchSchema.safeParse({ windowDays: NEW_WINDOW_DAYS_MAX + 1 }).success).toBe(false);
    expect(leadSearchSchema.safeParse({ name: "x".repeat(101) }).success).toBe(false);
    expect(leadSearchSchema.safeParse({ categories: ["brewery"] }).success).toBe(false);
  });
});

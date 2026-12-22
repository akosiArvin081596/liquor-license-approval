import { z } from "zod";

// Shared lead vocabulary (C0 contract). The Prisma enums mirror these lists;
// domain.enums.test.ts fails if they drift apart. The TABC code-to-category
// mapping is not here: T2 owns src/lib/categories.ts.

/** Display order: distributors first (Deshorn's priority). */
export const LEAD_CATEGORIES = ["distributor", "bar", "restaurant", "package_store", "other"] as const;
export type LeadCategory = (typeof LEAD_CATEGORIES)[number];
export const LEAD_CATEGORY_LABELS: Record<LeadCategory, string> = {
  distributor: "Distributor / wholesaler",
  bar: "Bar",
  restaurant: "Restaurant",
  package_store: "Liquor / package store",
  other: "Other",
};

export const IMPORT_DATASETS = [
  "tabc_licenses",
  "tabc_pending",
  "comptroller_mixed_beverage",
  "comptroller_franchise",
] as const;
export type ImportDataset = (typeof IMPORT_DATASETS)[number];

export const IMPORT_STATUSES = ["running", "succeeded", "failed"] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/** Counties shown first; "focus" in a search means these two. */
export const FOCUS_COUNTIES = ["Harris", "Montgomery"] as const;

/** "New" = original issue date within this many days (adjustable per search). */
export const NEW_WINDOW_DAYS_DEFAULT = 30;
export const NEW_WINDOW_DAYS_MAX = 365;

export const ROLES = ["admin", "staff"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const roleSchema = z.enum(ROLES);
export const leadCategorySchema = z.enum(LEAD_CATEGORIES);

/** One portal search. County scope: the focus counties, statewide, or one county by name. */
export const leadSearchSchema = z.object({
  county: z.string().trim().min(1).max(60).default("focus"),
  windowDays: z.coerce.number().int().min(1).max(NEW_WINDOW_DAYS_MAX).default(NEW_WINDOW_DAYS_DEFAULT),
  categories: z.array(leadCategorySchema).max(LEAD_CATEGORIES.length).optional(),
  zip5: z
    .string()
    .regex(/^\d{5}$/, "Enter a 5-digit ZIP")
    .optional(),
  city: z.string().trim().min(1).max(100).optional(),
  name: z.string().trim().min(1).max(100).optional(),
});
export type LeadSearch = z.infer<typeof leadSearchSchema>;

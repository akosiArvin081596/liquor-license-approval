import type { LeadCategory } from "./domain.ts";

// TABC licence-type codes mapped to Deshorn's categories (docs/PLAN.md § 2).
// Unknown or empty codes fall through to "other": no row is ever dropped.

export const DISTRIBUTOR_CODES: readonly string[] = ["BB", "BC", "W", "X"];
export const RESTAURANT_BASE_CODES: readonly string[] = ["MB", "BG"];
export const BAR_CODES: readonly string[] = ["MB", "BG", "BE", "N", "NB", "NE"];
export const PACKAGE_STORE_CODES: readonly string[] = ["P", "Q", "BQ", "BF"];

/** TABC's tier for wholesale licences (Arvin, 2026-12-22, T2 plan Q4). */
export const DISTRIBUTION_TIER = "distribution";

export type CategoryInput = {
  licenseType: string | null | undefined;
  tier?: string | null;
  foodAndBeverage?: boolean;
};

export function normalizeCode(code: string | null | undefined): string {
  return (code ?? "").trim().toUpperCase();
}

export function categorize({ licenseType, tier, foodAndBeverage = false }: CategoryInput): LeadCategory {
  const code = normalizeCode(licenseType);
  if (DISTRIBUTOR_CODES.includes(code)) return "distributor";
  if ((tier ?? "").trim().toLowerCase() === DISTRIBUTION_TIER) return "distributor";
  // TABC has no restaurant licence: a restaurant is an MB or BG holder with the FB certificate.
  if (foodAndBeverage && RESTAURANT_BASE_CODES.includes(code)) return "restaurant";
  if (BAR_CODES.includes(code)) return "bar";
  if (PACKAGE_STORE_CODES.includes(code)) return "package_store";
  return "other";
}

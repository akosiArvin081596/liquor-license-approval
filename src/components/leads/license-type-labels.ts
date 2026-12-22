// TABC licence and permit names by code, as TABC writes them on
// https://www.tabc.texas.gov/licensing/license_and_permit_description.asp (read 2026-12-22).
// T3 keeps its own list for now; the lead merges it with T2's mapping once both land (Arvin, Q2).
const LICENSE_TYPE_LABELS: Record<string, string> = {
  AW: "Manufacturer's Agent's Warehousing Permit",
  BB: "General Distributor's License",
  BC: "Branch Distributor's License",
  BE: "Retail Dealer's On-Premise License",
  BF: "Retail Dealer's Off-Premise License",
  BG: "Wine and Malt Beverage Retailer's Permit",
  BN: "Nonresident Brewer's License",
  BP: "Brewpub License",
  BQ: "Wine and Malt Beverage Retailer's Off-Premise Permit",
  BW: "Brewer's License",
  C: "Carrier's Permit",
  CD: "Consumer Delivery Permit",
  D: "Distiller's and Rectifier's Permit",
  DS: "Out-Of-State Winery Direct Shipper's Permit",
  E: "Local Cartage Permit",
  ET: "Third-Party Local Cartage Permit",
  FB: "Food and Beverage Certificate",
  FC: "Forwarding Center Authority",
  G: "Winery Permit",
  J: "Bonded Warehouse Permit",
  JD: "Bonded Warehouse Permit",
  LH: "Late Hours Certificate",
  LP: "Local Distributor's Permit",
  MB: "Mixed Beverage Permit",
  N: "Private Club Registration Permit",
  NB: "Private Club Malt Beverage and Wine Permit",
  NE: "Private Club Exemption Certificate",
  NT: "Nonprofit Entity Temporary Event Permit",
  P: "Package Store Permit",
  PR: "Promotional Permit",
  Q: "Wine-Only Package Store Permit",
  S: "Nonresident Seller's Permit",
  SD: "Brewer's Self-Distribution License",
  TR: "Passenger Transportation Permit",
  W: "Wholesaler's Permit",
  WP: "Water Park Permit",
  X: "General Class B Wholesaler's Permit",
};

/** TABC's name for a licence type code, or null for a code not on TABC's list (the code is shown alone). */
export function licenseTypeLabel(code: string): string | null {
  return LICENSE_TYPE_LABELS[code.trim().toUpperCase()] ?? null;
}

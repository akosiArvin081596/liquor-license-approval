import { permitKeyForLicense } from "@/server/import/comptroller/map";

import { getSourceAsOf } from "./as-of";
import type { LeadsDb } from "./leads-db";

// Texas Comptroller facts for one licence (docs/plans/C1a-official-facts.md § 5). Amounts are
// formatted here, on the server; the browser only displays them (house rule on money figures).

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** A stored Decimal as US dollars, formatted from its exact string, never through a float. */
function dollars(value: { toFixed(digits: number): string } | null): string | null {
  // Intl formats a numeric string exactly (ECMA-402 "Intl.NumberFormat v3"), keeping all cents.
  return value === null ? null : usd.format(value.toFixed(2) as `${number}`);
}

export type ReceiptFacts = {
  obligationMonth: Date;
  total: string | null;
  liquor: string | null;
  wine: string | null;
  beer: string | null;
  coverCharge: string | null;
};

export type EntityFacts = {
  organizationType: string | null;
  sosFileNumber: string | null;
  sosCharterDate: Date | null;
  sosStatusCode: string | null;
  sosStatusDate: Date | null;
  naicsCode: string | null;
};

export type OfficialFacts = {
  receipt: ReceiptFacts;
  receiptsAsOf: Date | null;
  /** Null when the filer has no active franchise-tax record (or is an individual). */
  entity: EntityFacts | null;
  entityAsOf: Date | null;
};

/** The latest receipts and entity facts for a licence still in the source, or null if none match. */
export async function getOfficialFacts(
  db: LeadsDb,
  licence: { licenseType: string; licenseId: string },
): Promise<OfficialFacts | null> {
  const receipt = await db.mixedBeverageReceipt.findFirst({
    where: { permitNumber: permitKeyForLicense(licence.licenseType, licence.licenseId), removedFromSourceAt: null },
    orderBy: { obligationMonth: "desc" },
    select: {
      taxpayerNumber: true,
      obligationMonth: true,
      totalReceipts: true,
      liquorReceipts: true,
      wineReceipts: true,
      beerReceipts: true,
      coverChargeReceipts: true,
    },
  });
  if (!receipt) return null;

  const [entity, receiptsAsOf, entityAsOf] = await Promise.all([
    receipt.taxpayerNumber
      ? db.franchiseTaxpayer.findFirst({
          where: { taxpayerNumber: receipt.taxpayerNumber, removedFromSourceAt: null },
          select: {
            organizationType: true,
            sosFileNumber: true,
            sosCharterDate: true,
            sosStatusCode: true,
            sosStatusDate: true,
            naicsCode: true,
          },
        })
      : null,
    getSourceAsOf(db, "comptroller_mixed_beverage"),
    getSourceAsOf(db, "comptroller_franchise"),
  ]);

  return {
    receipt: {
      obligationMonth: receipt.obligationMonth,
      total: dollars(receipt.totalReceipts),
      liquor: dollars(receipt.liquorReceipts),
      wine: dollars(receipt.wineReceipts),
      beer: dollars(receipt.beerReceipts),
      coverCharge: dollars(receipt.coverChargeReceipts),
    },
    receiptsAsOf,
    entity,
    entityAsOf,
  };
}

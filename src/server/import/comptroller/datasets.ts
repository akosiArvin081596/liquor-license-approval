import type { z } from "zod";

import type { Prisma } from "../../../generated/prisma/client.ts";
import type { DatasetConfig, ParseResult } from "../datasets.ts";
import {
  FRANCHISE_SELECT,
  franchiseRowSchema,
  mapFranchiseRow,
  mapReceiptRow,
  RECEIPT_SELECT,
  receiptRowSchema,
  type FranchiseFields,
  type ReceiptFields,
} from "./map.ts";

// The two Comptroller datasets as T2 dataset configs, so T2's applyImport writes them with the
// same transaction, lock, mass-removal guard and "unchanged rows are never written" rule.

/** Months of receipts kept, counted back from the newest month in the source (plan § 4). */
export const RECEIPT_WINDOW_MONTHS = 3;

function parser<S extends z.ZodTypeAny, F>(schema: S, map: (row: z.infer<S>) => F) {
  return (raw: unknown): ParseResult<F> => {
    const result = schema.safeParse(raw);
    if (!result.success) {
      return { ok: false, badFields: result.error.issues.map((issue) => String(issue.path[0] ?? "row")) };
    }
    try {
      return { ok: true, fields: map(result.data) };
    } catch {
      return { ok: false, badFields: ["value"] };
    }
  };
}

const receiptSelect = {
  id: true,
  removedFromSourceAt: true,
  permitNumber: true,
  taxpayerNumber: true,
  obligationMonth: true,
  liquorReceipts: true,
  wineReceipts: true,
  beerReceipts: true,
  coverChargeReceipts: true,
  totalReceipts: true,
} satisfies Prisma.MixedBeverageReceiptSelect;

const franchiseSelect = {
  id: true,
  removedFromSourceAt: true,
  taxpayerNumber: true,
  organizationType: true,
  sosFileNumber: true,
  sosCharterDate: true,
  sosStatusCode: true,
  sosStatusDate: true,
  naicsCode: true,
} satisfies Prisma.FranchiseTaxpayerSelect;

const money = (value: Prisma.Decimal | null) => (value === null ? null : value.toFixed(2));

export const receiptsDataset: DatasetConfig<ReceiptFields> = {
  dataset: "comptroller_mixed_beverage",
  sodaId: "naix-2893",
  sourceKey: "tabc_permit_number,obligation_end_date_yyyymmdd",
  select: RECEIPT_SELECT,
  // A month leaves the window as a new one arrives, so about a third of rows go each month.
  massRemovalLimit: 0.5,
  parse: parser(receiptRowSchema, mapReceiptRow),
  key: (f) => `${f.permitNumber}|${f.obligationMonth.toISOString().slice(0, 10)}`,
  store: (tx) => ({
    findAll: async () =>
      (await tx.mixedBeverageReceipt.findMany({ select: receiptSelect })).map((row) => ({
        ...row,
        liquorReceipts: money(row.liquorReceipts),
        wineReceipts: money(row.wineReceipts),
        beerReceipts: money(row.beerReceipts),
        coverChargeReceipts: money(row.coverChargeReceipts),
        totalReceipts: money(row.totalReceipts),
      })),
    createMany: (rows) => tx.mixedBeverageReceipt.createMany({ data: rows }),
    update: (id, data) => tx.mixedBeverageReceipt.update({ where: { id }, data }),
    markRemoved: (ids, data) => tx.mixedBeverageReceipt.updateMany({ where: { id: { in: ids } }, data }),
  }),
};

export const franchiseDataset: DatasetConfig<FranchiseFields> = {
  dataset: "comptroller_franchise",
  sodaId: "9cir-efmm",
  sourceKey: "taxpayer_number",
  select: FRANCHISE_SELECT,
  massRemovalLimit: 0.5,
  parse: parser(franchiseRowSchema, mapFranchiseRow),
  key: (f) => f.taxpayerNumber,
  store: (tx) => ({
    findAll: () => tx.franchiseTaxpayer.findMany({ select: franchiseSelect }),
    createMany: (rows) => tx.franchiseTaxpayer.createMany({ data: rows }),
    update: (id, data) => tx.franchiseTaxpayer.update({ where: { id }, data }),
    markRemoved: (ids, data) => tx.franchiseTaxpayer.updateMany({ where: { id: { in: ids } }, data }),
  }),
};

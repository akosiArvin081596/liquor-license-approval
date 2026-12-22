import type { ImportDataset } from "../../lib/domain.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import {
  LICENSE_SELECT,
  licenseRowSchema,
  mapLicenseRow,
  mapPendingRow,
  PENDING_SELECT,
  pendingRowSchema,
  type LicenseFields,
  type PendingFields,
} from "./map.ts";

// One config per TABC dataset (T2 plan § 5). The store gives apply.ts typed
// access to the dataset's table inside the import transaction.

export type ParseResult<F> = { ok: true; fields: F } | { ok: false; badFields: string[] };

/** Bookkeeping columns the import writes besides the source fields. */
export type Bookkeeping = {
  firstSeenAt?: Date;
  lastSeenAt?: Date;
  removedFromSourceAt?: Date | null;
  lastImportRunId: string;
};

export type ExistingRow<F> = F & { id: string; removedFromSourceAt: Date | null };

export type LeadStore<F> = {
  findAll(): Promise<ExistingRow<F>[]>;
  createMany(rows: (F & Bookkeeping)[]): Promise<unknown>;
  update(id: string, data: F & Bookkeeping): Promise<unknown>;
  markRemoved(ids: string[], data: Bookkeeping): Promise<unknown>;
};

export type DatasetConfig<F> = {
  dataset: ImportDataset;
  sodaId: string;
  /** The SODA key field: unique in the source and the stable paging order. */
  sourceKey: string;
  select: readonly string[];
  /** Above this share of active rows newly missing, the run fails (Arvin, T2 plan Q3). */
  massRemovalLimit: number;
  parse(raw: unknown): ParseResult<F>;
  key(fields: F): string;
  store(tx: Prisma.TransactionClient): LeadStore<F>;
};

function parseWith<S extends { safeParse(raw: unknown): { success: boolean } }, F>(
  schema: S,
  map: (row: never) => F,
): (raw: unknown) => ParseResult<F> {
  return (raw) => {
    const result = schema.safeParse(raw) as
      | { success: true; data: unknown }
      | { success: false; error: { issues: { path: PropertyKey[] }[] } };
    if (!result.success) {
      return { ok: false, badFields: result.error.issues.map((issue) => String(issue.path[0] ?? "row")) };
    }
    try {
      return { ok: true, fields: map(result.data as never) };
    } catch {
      return { ok: false, badFields: ["date"] };
    }
  };
}

const licenseSelect = {
  id: true,
  removedFromSourceAt: true,
  licenseId: true,
  licenseType: true,
  category: true,
  tier: true,
  subordinates: true,
  foodAndBeverage: true,
  primaryStatus: true,
  secondaryStatus: true,
  licenseStatus: true,
  originalIssueDate: true,
  currentIssuedDate: true,
  expirationDate: true,
  statusChangeDate: true,
  tradeName: true,
  owner: true,
  address: true,
  address2: true,
  city: true,
  state: true,
  zip: true,
  zip5: true,
  county: true,
  mailAddress: true,
  mailAddress2: true,
  mailCity: true,
  mailState: true,
  mailZip: true,
  applicationId: true,
  applicationSubmissionDate: true,
} satisfies Prisma.LicenseSelect;

const pendingSelect = {
  id: true,
  removedFromSourceAt: true,
  applicationId: true,
  licenseType: true,
  category: true,
  applicationStatus: true,
  submissionDate: true,
  primaryLicenseId: true,
  subordinateLicenseId: true,
  tradeName: true,
  owner: true,
  address: true,
  address2: true,
  city: true,
  state: true,
  zip: true,
  zip5: true,
  county: true,
} satisfies Prisma.PendingApplicationSelect;

export const licensesDataset: DatasetConfig<LicenseFields> = {
  dataset: "tabc_licenses",
  sodaId: "7hf9-qc9f",
  sourceKey: "license_id",
  select: LICENSE_SELECT,
  massRemovalLimit: 0.1,
  parse: parseWith(licenseRowSchema, mapLicenseRow),
  key: (fields) => fields.licenseId,
  store: (tx) => ({
    findAll: () => tx.license.findMany({ select: licenseSelect }),
    createMany: (rows) => tx.license.createMany({ data: rows }),
    update: (id, data) => tx.license.update({ where: { id }, data }),
    markRemoved: (ids, data) => tx.license.updateMany({ where: { id: { in: ids } }, data }),
  }),
};

export const pendingDataset: DatasetConfig<PendingFields> = {
  dataset: "tabc_pending",
  sodaId: "mxm5-tdpj",
  sourceKey: "application_id",
  select: PENDING_SELECT,
  // Applications leave this list as TABC decides them, so more churn is normal.
  massRemovalLimit: 0.5,
  parse: parseWith(pendingRowSchema, mapPendingRow),
  key: (fields) => fields.applicationId,
  store: (tx) => ({
    findAll: () => tx.pendingApplication.findMany({ select: pendingSelect }),
    createMany: (rows) => tx.pendingApplication.createMany({ data: rows }),
    update: (id, data) => tx.pendingApplication.update({ where: { id }, data }),
    markRemoved: (ids, data) => tx.pendingApplication.updateMany({ where: { id: { in: ids } }, data }),
  }),
};

export const DATASETS = { licenses: licensesDataset, pending: pendingDataset } as const;
export type DatasetName = keyof typeof DATASETS;

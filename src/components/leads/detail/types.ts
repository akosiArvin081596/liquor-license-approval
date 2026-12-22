import type { ApplicationDetail, LicenseDetail } from "@/server/leads/detail";

/** What every detail section receives. Phase B adds a state; Phase C adds sections, not fields here. */
export type LeadDetailData =
  | { kind: "license"; record: LicenseDetail; asOf: Date | null; now: Date }
  | { kind: "application"; record: ApplicationDetail; asOf: Date | null; now: Date };

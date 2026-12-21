import { z } from "zod";

// Shared domain vocabulary (C0 contract). The Prisma enums mirror these lists;
// domain.transitions.test.ts fails if they drift apart.

export const AGENCIES = ["TTB", "WA_LCB", "OR_OLCC"] as const;
export type Agency = (typeof AGENCIES)[number];
export const AGENCY_LABELS: Record<Agency, string> = {
  TTB: "TTB (federal)",
  WA_LCB: "Washington LCB",
  OR_OLCC: "Oregon OLCC",
};

export const APPLICATION_STATUSES = [
  "draft",
  "filed",
  "under_review",
  "info_requested",
  "approved",
  "denied",
  "withdrawn",
  "renewal_due",
  "renewed",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_SOURCES = ["regulator_portal", "email", "call", "counsel", "internal"] as const;
export type StatusSource = (typeof STATUS_SOURCES)[number];

export const ROLES = ["admin", "staff", "counsel"] as const;
export type Role = (typeof ROLES)[number];
/** Roles that may change records. `counsel` is read-only. */
export const WRITER_ROLES: readonly Role[] = ["admin", "staff"];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/**
 * Allowed status changes. The regulator decides from review or while it waits on
 * our answer; a filing can be withdrawn while it is still open. Draft for
 * Deshorn's review (C0 plan, assumption C-A2).
 */
export const TRANSITIONS: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  draft: ["filed", "withdrawn"],
  filed: ["under_review", "withdrawn"],
  under_review: ["info_requested", "approved", "denied", "withdrawn"],
  info_requested: ["under_review", "approved", "denied", "withdrawn"],
  approved: ["renewal_due"],
  renewal_due: ["renewed"],
  denied: [],
  withdrawn: [],
  renewed: [],
};

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  if (!Object.hasOwn(TRANSITIONS, from)) return false;
  return TRANSITIONS[from].includes(to);
}

export class TransitionError extends Error {
  constructor(
    readonly from: string,
    readonly to: string,
  ) {
    super(`Status change ${from} → ${to} is not allowed`);
    this.name = "TransitionError";
  }
}

export function assertTransition(from: ApplicationStatus, to: ApplicationStatus): void {
  if (!canTransition(from, to)) throw new TransitionError(from, to);
}

export const agencySchema = z.enum(AGENCIES);
export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);
export const statusSourceSchema = z.enum(STATUS_SOURCES);
export const roleSchema = z.enum(ROLES);

/** Input for one status change: where the news came from and when it was true. */
export const statusChangeSchema = z.object({
  applicationId: z.string().min(1),
  to: applicationStatusSchema,
  source: statusSourceSchema,
  asOf: z.coerce.date(),
  note: z.string().max(2000).optional(),
});
export type StatusChangeInput = z.infer<typeof statusChangeSchema>;

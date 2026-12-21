import { describe, expect, it } from "vitest";

import {
  ApplicationStatus as DbApplicationStatus,
  Agency as DbAgency,
  StatusSource as DbStatusSource,
} from "@/generated/prisma/enums";
import {
  AGENCIES,
  APPLICATION_STATUSES,
  STATUS_SOURCES,
  assertTransition,
  canTransition,
  type ApplicationStatus,
} from "@/lib/domain";

// The transitions the C0 plan lists (docs/plans/C0-contract.md § 3). Deshorn reviews them in the PR.
const ALLOWED: Array<[ApplicationStatus, ApplicationStatus]> = [
  ["draft", "filed"],
  ["draft", "withdrawn"],
  ["filed", "under_review"],
  ["filed", "withdrawn"],
  ["under_review", "info_requested"],
  ["info_requested", "under_review"],
  ["under_review", "approved"],
  ["under_review", "denied"],
  ["under_review", "withdrawn"],
  ["info_requested", "approved"],
  ["info_requested", "denied"],
  ["info_requested", "withdrawn"],
  ["approved", "renewal_due"],
  ["renewal_due", "renewed"],
];

const key = (from: string, to: string) => `${from}->${to}`;
const allowedKeys = new Set(ALLOWED.map(([f, t]) => key(f, t)));

describe("status transitions", () => {
  it("allows every listed transition", () => {
    for (const [from, to] of ALLOWED) {
      expect(canTransition(from, to), key(from, to)).toBe(true);
      expect(() => assertTransition(from, to)).not.toThrow();
    }
  });

  it("rejects every other pair, including staying in place", () => {
    for (const from of APPLICATION_STATUSES) {
      for (const to of APPLICATION_STATUSES) {
        if (allowedKeys.has(key(from, to))) continue;
        expect(canTransition(from, to), key(from, to)).toBe(false);
        expect(() => assertTransition(from, to), key(from, to)).toThrow();
      }
    }
  });

  it("rejects unknown statuses", () => {
    expect(canTransition("draft", "bogus" as ApplicationStatus)).toBe(false);
    expect(canTransition("bogus" as ApplicationStatus, "filed")).toBe(false);
  });
});

describe("domain enums match the database enums", () => {
  it("statuses, agencies and sources are identical sets", () => {
    expect([...APPLICATION_STATUSES].sort()).toEqual(Object.values(DbApplicationStatus).sort());
    expect([...AGENCIES].sort()).toEqual(Object.values(DbAgency).sort());
    expect([...STATUS_SOURCES].sort()).toEqual(Object.values(DbStatusSource).sort());
  });
});

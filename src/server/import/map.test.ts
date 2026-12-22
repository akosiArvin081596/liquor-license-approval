import { afterEach, describe, expect, it } from "vitest";

import { licenseRowSchema, mapLicenseRow, mapPendingRow, pendingRowSchema, toDate, toZip5 } from "./map";
import { licenseRow, pendingRow } from "./test-fixtures";

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("field mapping", () => {
  it("zip5 is the first five digits of a 9-digit or dashed ZIP", () => {
    expect(toZip5("770019999")).toBe("77001");
    expect(toZip5("77001-9999")).toBe("77001");
    expect(toZip5("77301")).toBe("77301");
    expect(toZip5("7730")).toBeNull();
    expect(toZip5(null)).toBeNull();
  });

  it.each(["America/Chicago", "Asia/Manila", "UTC"])("a SODA date keeps its calendar day under TZ=%s", (tz) => {
    process.env.TZ = tz;
    const date = toDate("2026-11-21T00:00:00.000");
    expect(date?.toISOString()).toBe("2026-11-21T00:00:00.000Z");
  });

  it("an impossible calendar date throws", () => {
    expect(() => toDate("2026-02-30T00:00:00.000")).toThrow();
  });

  it("maps a licence row to the License fields, with no phone", () => {
    const raw = licenseRow(1, { fb: "1", phone: "5550100", zip: "77001-2345" });
    const fields = mapLicenseRow(licenseRowSchema.parse(raw));
    expect(fields).toMatchObject({
      licenseId: "900001",
      licenseType: "MB",
      category: "restaurant",
      foodAndBeverage: true,
      zip: "77001-2345",
      zip5: "77001",
      county: "Harris",
    });
    expect(fields).not.toHaveProperty("phone");
    expect(Object.values(fields)).not.toContain("5550100");
  });

  it("original and current issue dates map to their own fields (renewals are not new)", () => {
    const raw = licenseRow(2, {
      original_issue_date: "2020-03-04T00:00:00.000",
      current_issued_date: "2026-12-15T00:00:00.000",
    });
    const fields = mapLicenseRow(licenseRowSchema.parse(raw));
    expect(fields.originalIssueDate?.toISOString().slice(0, 10)).toBe("2020-03-04");
    expect(fields.currentIssuedDate?.toISOString().slice(0, 10)).toBe("2026-12-15");
  });

  it("a missing original issue date stays null, never the current date", () => {
    const raw = licenseRow(3, { original_issue_date: undefined });
    expect(mapLicenseRow(licenseRowSchema.parse(raw)).originalIssueDate).toBeNull();
  });

  it("fb is a SODA number: '1' is true, null or missing is false", () => {
    expect(mapLicenseRow(licenseRowSchema.parse(licenseRow(4, { fb: "1" }))).foodAndBeverage).toBe(true);
    expect(mapLicenseRow(licenseRowSchema.parse(licenseRow(5, { fb: null }))).foodAndBeverage).toBe(false);
    expect(mapLicenseRow(licenseRowSchema.parse(licenseRow(6))).foodAndBeverage).toBe(false);
  });

  it("a non-numeric fb, a missing key or a missing code fails validation", () => {
    expect(licenseRowSchema.safeParse(licenseRow(7, { fb: "Y" })).success).toBe(false);
    expect(licenseRowSchema.safeParse(licenseRow(8, { license_id: undefined })).success).toBe(false);
    expect(licenseRowSchema.safeParse(licenseRow(9, { license_type: " " })).success).toBe(false);
  });

  it("empty text becomes null and text is trimmed", () => {
    const fields = mapLicenseRow(licenseRowSchema.parse(licenseRow(10, { address_2: "  ", city: " Sampleton " })));
    expect(fields.address2).toBeNull();
    expect(fields.city).toBe("Sampleton");
  });

  it("maps a pending row; a pending MB or BG is a bar, FB is other", () => {
    const fields = mapPendingRow(pendingRowSchema.parse(pendingRow(1, { primary_license_id: "123" })));
    expect(fields).toMatchObject({
      applicationId: "800001",
      category: "bar",
      applicationStatus: "Received",
      primaryLicenseId: "123",
      zip5: "77301",
    });
    expect(mapPendingRow(pendingRowSchema.parse(pendingRow(2, { license_type: "FB" }))).category).toBe("other");
  });
});

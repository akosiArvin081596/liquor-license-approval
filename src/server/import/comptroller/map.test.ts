import { describe, expect, it } from "vitest";

import { franchiseDataset, receiptsDataset } from "./datasets";
import { entityTaxpayerNumber, permitKeyForLicense, RECEIPT_SELECT, toMoney } from "./map";
import { windowStart } from "./run";

// Made-up values only: no real permit or taxpayer number.

const receipt = (overrides: Record<string, unknown> = {}) => ({
  tabc_permit_number: "MB912345678",
  taxpayer_number: "32000000001",
  obligation_end_date_yyyymmdd: "2026-10-31T00:00:00.000",
  liquor_receipts: "1200",
  wine_receipts: "300.5",
  beer_receipts: "0",
  cover_charge_receipts: null,
  total_receipts: "1500.50",
  ...overrides,
});

describe("Comptroller mapping", () => {
  it("builds the permit key from the licence type and TABC's license_id", () => {
    expect(permitKeyForLicense("MB", "912345678")).toBe("MB912345678");
    expect(permitKeyForLicense(" nb ", " 200000001 ")).toBe("NB200000001");
    // Both sides of the join use the same spelling, whatever the id holds.
    expect(permitKeyForLicense("MB", "seed-L05")).toBe("MBSEED-L05");
    expect(receiptsDataset.parse(receipt({ tabc_permit_number: "MBseed-L05" }))).toMatchObject({
      fields: { permitNumber: "MBSEED-L05" },
    });
  });

  it("keeps entity taxpayer numbers and drops ones that start with 1 or are malformed", () => {
    expect(entityTaxpayerNumber("32000000001")).toBe("32000000001");
    expect(entityTaxpayerNumber("12000000001")).toBeNull();
    expect(entityTaxpayerNumber("3200000000")).toBeNull();
    expect(entityTaxpayerNumber(null)).toBeNull();
  });

  it("formats amounts exactly, with two decimals and no float rounding", () => {
    expect(toMoney("1200")).toBe("1200.00");
    expect(toMoney("300.5")).toBe("300.50");
    expect(toMoney("0.1")).toBe("0.10");
    expect(toMoney("99999999999.99")).toBe("99999999999.99");
    expect(toMoney("-0")).toBe("0.00");
    expect(toMoney("-12.30")).toBe("-12.30");
    expect(toMoney(null)).toBeNull();
  });

  it("maps a receipt row, keeping the calendar day and dropping an individual's taxpayer number", () => {
    const parsed = receiptsDataset.parse(receipt({ taxpayer_number: "12000000001", tabc_permit_number: "mb 912345678" }));
    expect(parsed).toEqual({
      ok: true,
      fields: {
        permitNumber: "MB912345678",
        taxpayerNumber: null,
        obligationMonth: new Date(Date.UTC(2026, 9, 31)),
        liquorReceipts: "1200.00",
        wineReceipts: "300.50",
        beerReceipts: "0.00",
        coverChargeReceipts: null,
        totalReceipts: "1500.50",
      },
    });
  });

  it("fails validation on a missing permit, a bad amount or a bad date", () => {
    expect(receiptsDataset.parse(receipt({ tabc_permit_number: undefined }))).toMatchObject({ ok: false });
    expect(receiptsDataset.parse(receipt({ total_receipts: "12.345" }))).toMatchObject({ ok: false });
    expect(receiptsDataset.parse(receipt({ obligation_end_date_yyyymmdd: "2026-02-30T00:00:00" }))).toMatchObject({ ok: false });
  });

  it("selects no name or address field", () => {
    expect(RECEIPT_SELECT.some((f) => /name|address/.test(f))).toBe(false);
    expect(franchiseDataset.select.some((f) => /name|address/.test(f))).toBe(false);
  });

  it("maps a franchise row, including the oddly named NAICS field", () => {
    const parsed = franchiseDataset.parse({
      taxpayer_number: "32000000001",
      taxpayer_organizational_type: "CL",
      secretary_of_state_sos_or_coa_file_number: "0800000001",
      sos_charter_date: "2019-03-04T00:00:00.000",
      sos_status_code: "A",
      _621111: "722410",
    });
    expect(parsed).toMatchObject({
      ok: true,
      fields: { organizationType: "CL", sosCharterDate: new Date(Date.UTC(2019, 2, 4)), naicsCode: "722410", sosStatusDate: null },
    });
    expect(franchiseDataset.parse({ taxpayer_number: "12000000001" })).toMatchObject({ ok: false });
  });

  it("starts the window three month-ends before the newest month", () => {
    expect(windowStart("2026-12-31T00:00:00.000")).toBe("2026-09-30T00:00:00");
    expect(windowStart("2027-02-28T00:00:00.000")).toBe("2026-11-30T00:00:00");
  });
});

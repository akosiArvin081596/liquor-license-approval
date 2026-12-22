import { describe, expect, it } from "vitest";

import { isInWindow, newWindow, texasToday } from "./window";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("the new window in Texas time", () => {
  it("takes today from Texas, not UTC (CST is UTC-6 in December)", () => {
    expect(texasToday(new Date("2026-12-22T05:59:59Z"))).toEqual(day("2026-12-21"));
    expect(texasToday(new Date("2026-12-22T06:00:00Z"))).toEqual(day("2026-12-22"));
  });

  it("a 30-day window on Dec 21 runs from Nov 21 to Dec 21, both inclusive", () => {
    const window = newWindow(30, new Date("2026-12-21T18:00:00Z"));
    expect(window).toEqual({ start: day("2026-11-21"), end: day("2026-12-21") });
    expect(isInWindow(day("2026-11-21"), window)).toBe(true);
    expect(isInWindow(day("2026-11-20"), window)).toBe(false);
    expect(isInWindow(day("2026-12-21"), window)).toBe(true);
    expect(isInWindow(day("2026-12-22"), window)).toBe(false);
    expect(isInWindow(null, window)).toBe(false);
  });

  it("follows daylight time too (CDT is UTC-5 in July)", () => {
    expect(texasToday(new Date("2026-07-02T04:59:59Z"))).toEqual(day("2026-07-01"));
    expect(texasToday(new Date("2026-07-02T05:00:00Z"))).toEqual(day("2026-07-02"));
  });
});

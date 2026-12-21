import { describe, expect, it } from "vitest";

import { safeNext } from "@/lib/safe-next";

describe("safeNext only allows same-origin paths", () => {
  it("keeps a plain app path with its query", () => {
    expect(safeNext("/applications")).toBe("/applications");
    expect(safeNext("/applications/abc?tab=docs")).toBe("/applications/abc?tab=docs");
  });

  it("falls back to / for anything that could leave the site", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "applications",
      "//evil.example",
      "/\\evil.example",
      "https://evil.example/",
      "javascript:alert(1)",
      "/%2F%2Fevil.example",
      " /applications",
      "/%E0%A4%A",
    ]) {
      expect(safeNext(bad), String(bad)).toBe("/");
    }
  });

  it("never sends a signed-in user back to the auth pages", () => {
    expect(safeNext("/sign-in")).toBe("/");
    expect(safeNext("/two-factor/setup")).toBe("/");
  });
});

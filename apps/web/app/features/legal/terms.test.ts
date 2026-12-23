// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { isUpcoming, longDate, safeNext } from "./terms";
import type { TermsStatus } from "./terms";

const page = (version: string, changed = false) => ({
  version,
  updated: "25 November 2026",
  effectiveFrom: "2026-11-25",
  path: "/terms",
  changed,
});
const status = (over: Partial<TermsStatus>): TermsStatus => ({
  required: true,
  agreed: false,
  firstTime: false,
  terms: page("0.1"),
  privacyNotice: page("0.2"),
  ...over,
});

describe("terms acceptance helpers", () => {
  it("is upcoming only when not required and not yet agreed", () => {
    expect(isUpcoming(status({ required: false, agreed: false }))).toBe(true);
    expect(isUpcoming(status({ required: true, agreed: false }))).toBe(false);
    expect(isUpcoming(status({ required: false, agreed: true }))).toBe(false);
  });

  it("writes a UK date in full", () => {
    expect(longDate("2026-12-09")).toBe("9 December 2026");
    expect(longDate("2027-01-01")).toBe("1 January 2027");
  });

  it("keeps the next page on this site, and never back to the acceptance page", () => {
    expect(safeNext("/app/budget?tab=x")).toBe("/app/budget?tab=x");
    expect(safeNext("/")).toBe("/");
    for (const bad of [
      "https://evil.example/",
      "//evil.example",
      String.raw`/\evil.example`,
      "javascript:alert(1)",
      "",
      null,
      "/terms-acceptance",
      "/terms-acceptance?next=/app",
      "/app\n",
    ]) {
      expect(safeNext(bad), String(bad)).toBe("/app");
    }
  });
});

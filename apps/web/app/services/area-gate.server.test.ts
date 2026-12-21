import { describe, expect, it } from "vite-plus/test";
import { areaOfPath } from "./area-gate.server";

describe("areaOfPath", () => {
  it.each([
    ["/app/budget", "budget"],
    ["/app/take-home", "pay"],
    ["/app/mortgage", "mortgage"],
    ["/app/mortgage-estimates", "mortgageEstimates"],
    ["/app/accounts", "accountsList"],
    ["/app/accounts/history", "netWorthHistory"],
    ["/app/accounts/abc", "accountsList"],
    ["/app/self-assessment/self-employment", "selfAssessment"],
    ["/app/invoicing", "workLog"],
    ["/tools/stamp-duty", "calculators"],
    ["/household/join/abc", "household"],
    ["/app/plus", "plus"],
    ["/app/plus/return", "plus"],
  ])("%s belongs to %s", (path, area) => {
    expect(areaOfPath(path)).toBe(area);
  });

  it.each([
    "/",
    "/app/settings",
    "/app/profile",
    "/app/onboarding",
    "/app/budgeting",
    "/app/plusses",
  ])("%s belongs to no area", (path) => {
    expect(areaOfPath(path)).toBeUndefined();
  });
});

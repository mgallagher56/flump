// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { areaFor, hasOrbs } from "./areaFor";

describe("areaFor", () => {
  it.each([
    ["/", "home"],
    ["/app", "home"],
    ["/app/", "home"],
    ["/app/accounts", "accounts"],
    ["/app/accounts/history", "accounts"],
    ["/app/accounts/abc-123", "accounts"],
    ["/app/budget", "budget"],
    ["/app/take-home", "pay"],
    ["/app/self-assessment", "pay"],
    ["/app/self-assessment/employment", "pay"],
    ["/app/invoicing", "pay"],
    ["/app/split-costs/abc", "budget"],
    ["/app/plan-a-change/new", "budget"],
    ["/app/business", "pay"],
    ["/app/tax", "pay"],
    ["/app/tax/receipts/7", "pay"],
    ["/app/debt", "debt"],
    ["/app/mortgage", "mortgage"],
    ["/app/mortgage-estimates", "mortgage"],
    ["/app/savings", "savings"],
    ["/app/pension", "pension"],
    ["/app/retirement", "pension"],
    ["/app/onboarding", "onboarding"],
    ["/app/welcome", "onboarding"],
    ["/app/profile", "settings"],
    ["/app/profile/household", "settings"],
    ["/app/settings", "settings"],
    ["/app/settingsx", "other"],
    ["/app/forecast", "other"],
    ["/app/imports", "other"],
    ["/tools", "other"],
    ["/appendix", "other"],
  ])("%s is %s", (pathname, area) => {
    expect(areaFor(pathname)).toBe(area);
  });
});

describe("hasOrbs", () => {
  it("is false on Settings and in onboarding, true everywhere else, other included", () => {
    expect(hasOrbs("settings")).toBe(false);
    expect(hasOrbs("onboarding")).toBe(false);
    expect(hasOrbs("other")).toBe(true);
    expect(hasOrbs("home")).toBe(true);
    expect(hasOrbs("debt")).toBe(true);
  });
});

import { isSidebarHiddenOn, sidebarPlace } from "./sidebarNav";

describe("sidebarPlace", () => {
  it.each([
    ["/", "home", true],
    ["/accounts", "accounts", true],
    ["/accounts/history", "accounts", false],
    ["/accounts/your-year", "accounts", false],
    ["/accounts/abc-123/edit", "accounts", false],
    ["/budget", "budget", true],
    ["/plan-a-change", "plans", true],
    ["/plan-a-change/new", "plans", false],
    ["/pay", "takeHome", true],
    ["/tax", "tax", true],
    ["/invoicing", "invoicing", true],
    ["/savings", "savings", true],
    ["/pension", "pension", true],
    ["/retirement", "retirement", true],
    ["/debt", "debt", true],
    ["/mortgage", "mortgage", true],
    ["/page/savings", "savings", true],
    ["/page/connectAi", "settings", false],
    ["/page/whatYouUse", "settings", false],
    ["/page/tools", "tools", true],
    ["/page/mortgage-estimates", "mortgage", false],
    ["/settings", "settings", true],
    ["/settings/security", "settings", false],
    ["/settings/plan", "settings", false],
    ["/calculators/stamp-duty", "tools", false],
    ["/page/learn", "learn", true],
    ["/page/moneyHelp", "moneyHelp", true],
    ["/learn/reading-your-payslip", "learn", false],
    ["/self-assessment/self-employed", "tax", false],
    ["/split-costs", "splitCosts", true],
    ["/split", "splitCosts", false],
    ["/business", "business", true],
    ["/split-costs/00000000-0000-4000-8000-000000000100", "splitCosts", false],
    ["/imports", "imports", true],
    ["/imports/b0000000-0000-4000-8000-000000000001", "imports", false],
    ["/profile", "profile", true],
  ])("%s is %s, its own page: %s", (path, key, atRoot) => {
    expect(sidebarPlace(path)).toEqual({ key, atRoot });
  });

  it.each(["/more", "/check-in", "/onboarding", "/page", "/nowhere"])("%s is no row", (path) => {
    expect(sidebarPlace(path)).toBeNull();
  });
});

describe("sidebarPlace for an account page shared by several pages", () => {
  it.each([
    ["/accounts/abc-123", "pension"],
    ["/accounts/abc-123/edit", "pension"],
    ["/accounts/abc-123/edit", "savings"],
    ["/accounts/abc-123", "debt"],
    ["/accounts/abc-123/edit", "mortgage"],
    ["/accounts/new", "pension"],
    ["/accounts/history", "home"],
  ])("%s opened from %s is that page's, under it", (path, opener) => {
    expect(sidebarPlace(path, opener)).toEqual({ key: opener, atRoot: false });
  });

  it.each([
    ["no opener, as a flump:// link", "/accounts/abc-123/edit", undefined],
    ["an opener that opens no shared page", "/accounts/abc-123/edit", "budget"],
    ["an opener that is not one string", "/accounts/abc-123/edit", ["pension", "home"]],
  ])("with %s, the path decides: Accounts", (_, path, opener) => {
    expect(sidebarPlace(path, opener)).toEqual({ key: "accounts", atRoot: false });
  });

  it("an opener changes nothing off the shared pages: Accounts' own list, another page", () => {
    expect(sidebarPlace("/accounts", "pension")).toEqual({ key: "accounts", atRoot: true });
    expect(sidebarPlace("/settings/security", "pension")).toEqual({
      key: "settings",
      atRoot: false,
    });
  });
});

describe("isSidebarHiddenOn", () => {
  it.each([
    ["/onboarding", true],
    ["/check-in", true],
    ["/", false],
    ["/accounts", false],
    ["/settings", false],
    ["/page/check-in-help", false],
  ])("%s: %s", (path, hidden) => {
    expect(isSidebarHiddenOn(path)).toBe(hidden);
  });
});

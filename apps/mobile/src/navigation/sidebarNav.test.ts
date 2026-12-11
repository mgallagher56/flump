import { isSidebarHiddenOn, sidebarPlace } from "./sidebarNav";

describe("sidebarPlace", () => {
  it.each([
    ["/", "home", true],
    ["/accounts", "accounts", true],
    ["/accounts/history", "accounts", false],
    ["/accounts/abc-123/edit", "accounts", false],
    ["/budget", "budget", true],
    ["/pay", "takeHome", true],
    ["/tax", "tax", true],
    ["/invoicing", "invoicing", true],
    ["/savings", "savings", true],
    ["/pension", "pension", true],
    ["/retirement", "retirement", true],
    ["/debt", "debt", true],
    ["/mortgage", "mortgage", true],
    ["/page/savings", "savings", true],
    ["/page/connectAi", "connectAi", true],
    ["/page/tools", "tools", true],
    ["/page/mortgage-estimates", "mortgage", false],
    ["/settings", "settings", true],
    ["/settings/security", "settings", false],
    ["/calculators/stamp-duty", "tools", false],
    ["/self-assessment/self-employed", "tax", false],
    ["/profile", "profile", true],
  ])("%s is %s, its own page: %s", (path, key, atRoot) => {
    expect(sidebarPlace(path)).toEqual({ key, atRoot });
  });

  it.each(["/more", "/check-in", "/onboarding", "/page", "/nowhere"])("%s is no row", (path) => {
    expect(sidebarPlace(path)).toBeNull();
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

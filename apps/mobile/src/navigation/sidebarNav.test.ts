import { isSidebarHiddenOn, sidebarCurrentKey } from "./sidebarNav";

describe("sidebarCurrentKey", () => {
  it.each([
    ["/", "home"],
    ["/accounts", "accounts"],
    ["/accounts/history", "accounts"],
    ["/accounts/abc-123/edit", "accounts"],
    ["/budget", "budget"],
    ["/pay", "takeHome"],
    ["/tax", "tax"],
    ["/invoicing", "invoicing"],
    ["/savings", "savings"],
    ["/pension", "pension"],
    ["/retirement", "retirement"],
    ["/debt", "debt"],
    ["/mortgage", "mortgage"],
    ["/page/savings", "savings"],
    ["/page/connectAi", "connectAi"],
    ["/page/tools", "tools"],
    ["/page/mortgage-estimates", "mortgage"],
    ["/settings", "settings"],
    ["/settings/security", "settings"],
    ["/calculators/stamp-duty", "tools"],
    ["/self-assessment/self-employed", "tax"],
    ["/profile", "profile"],
  ])("%s is %s", (path, key) => {
    expect(sidebarCurrentKey(path)).toBe(key);
  });

  it.each(["/more", "/check-in", "/onboarding", "/page", "/nowhere"])("%s is no row", (path) => {
    expect(sidebarCurrentKey(path)).toBeNull();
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

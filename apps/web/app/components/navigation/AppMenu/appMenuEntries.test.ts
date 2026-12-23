// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { MENU_FOOTER_ROUTES } from "../navConfig";
import { appMenuEntries, currentMenuRow, isCurrentMenuItem } from "./appMenuEntries";

/** Each row's key, a group with its pages' keys. */
const shape = (entries: ReturnType<typeof appMenuEntries>) =>
  entries.map(({ key, children }) =>
    children ? `${key}(${children.map((page) => page.key).join(",")})` : key,
  );

describe("appMenuEntries", () => {
  it("lists Home, the areas, Accounts, Tools and guides, then Settings", () => {
    expect(shape(appMenuEntries({ enabledPages: [] }))).toEqual([
      "home",
      "budget",
      "taxAndPay",
      "savingsAndPension(savings,pension,retirement)",
      "borrowing(debt,mortgage,mortgageEstimates)",
      "accounts",
      "toolsAndGuides(tools,learn,moneyHelp)",
      "settings",
    ]);
  });

  it("marks rows whose area is not open yet; the guides are open to everyone", () => {
    const soon = appMenuEntries({ enabledPages: [], features: [] })
      .flatMap((entry) => entry.children ?? [entry])
      .filter(({ comingSoon }) => comingSoon)
      .map(({ key }) => key);
    expect(soon).toEqual(expect.arrayContaining(["accounts", "tools", "savings"]));
    for (const key of ["home", "learn", "moneyHelp", "settings"]) {
      expect(soon).not.toContain(key);
    }
  });

  it("has no Tools and guides outside the UK, whose rules they are written for", () => {
    const abroad = shape(appMenuEntries({ enabledPages: [], country: "IE" }));
    expect(abroad.some((row) => row.startsWith("toolsAndGuides"))).toBe(false);
    expect(abroad).toContain("settings");
  });

  it("keeps every footer row somewhere in the menu", () => {
    const keys = appMenuEntries({ enabledPages: [] })
      .flatMap((entry) => entry.children ?? [entry])
      .map(({ key }) => key);
    expect(keys).toEqual(expect.arrayContaining(MENU_FOOTER_ROUTES.map(({ key }) => key)));
  });
});

describe("the current row", () => {
  it.each([
    ["/app/settings", "settings"],
    ["/app/settingsx", undefined],
    ["/app/profile", "profile"],
    ["/app/accounts/history", "accounts"],
    ["/tools", "tools"],
    ["/tools/mortgage-overpayment-vs-isa-calculator", "tools"],
    ["/toolsmith", undefined],
    ["/learn", "learn"],
    ["/learn/reading-your-payslip", "learn"],
    ["/learn/help", "moneyHelp"],
    ["/learn/help-with-living-costs", "learn"],
    ["/learning", undefined],
    ["/app/budget", undefined],
  ])("%s marks %s", (pathname, row) => {
    expect(currentMenuRow(pathname)).toBe(row);
  });

  it("marks Money guides on a guide but not on the help page, and Home only on Home", () => {
    const learn = { key: "learn", route: "/learn" };
    expect(isCurrentMenuItem(learn, "/learn/reading-your-payslip")).toBe(true);
    expect(isCurrentMenuItem(learn, "/learn/help")).toBe(false);
    const home = { key: "home", route: "/" };
    expect(isCurrentMenuItem(home, "/")).toBe(true);
    expect(isCurrentMenuItem(home, "/app/budget")).toBe(false);
    expect(isCurrentMenuItem({ key: "debt", route: "/app/debt" }, "/app/debt/plan")).toBe(true);
  });
});

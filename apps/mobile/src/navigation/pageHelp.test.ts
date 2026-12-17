import { PAGE_HELP_KEYS } from "@flump/api-contract";
import { pageHelpFor } from "./pageHelp";
import { ALL_TAB_ROUTES } from "./phoneTabs";

describe("pageHelpFor", () => {
  it("gives each tab with help copy its help, Home included", () => {
    expect(pageHelpFor("index")).toBe("home");
    expect(pageHelpFor("pay")).toBe("pay");
    expect(pageHelpFor("tax")).toBe("tax");
    expect(pageHelpFor("invoicing")).toBe("invoicing");
    // More is a list of places, not a page with help.
    expect(pageHelpFor("more")).toBeUndefined();
  });

  it("covers every help page through a tab route", () => {
    const shown = new Set(ALL_TAB_ROUTES.map((tab) => pageHelpFor(tab.routeName)));
    expect([...PAGE_HELP_KEYS].filter((key) => !shown.has(key))).toEqual([]);
  });

  it("gives a More page stacked over the tabs its help, Take-home pay as Pay's", () => {
    expect(pageHelpFor("page/[key]", "takeHome")).toBe("pay");
    expect(pageHelpFor("page/[key]", "retirement")).toBe("retirement");
    expect(pageHelpFor("page/[key]", "mortgage")).toBe("mortgage");
    expect(pageHelpFor("page/[key]", "mortgage-estimates")).toBeUndefined();
    expect(pageHelpFor("page/[key]", "connectAi")).toBeUndefined();
    expect(pageHelpFor("page/[key]")).toBeUndefined();
  });

  it("gives no help to other routes", () => {
    expect(pageHelpFor("settings/index")).toBeUndefined();
    expect(pageHelpFor("accounts/[id]")).toBeUndefined();
    expect(pageHelpFor("onboarding")).toBeUndefined();
  });

  it("finds nothing for a name an object carries from its prototype", () => {
    expect(pageHelpFor("constructor")).toBeUndefined();
    expect(pageHelpFor("toString")).toBeUndefined();
    expect(pageHelpFor("page/[key]", "constructor")).toBeUndefined();
  });
});

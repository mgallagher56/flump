import { DEFAULT_PHONE_TABS } from "@flump/api-contract";
import { TABS } from "./navItems";
import {
  areaTabPathFor,
  barPlaceFor,
  enabledPhoneTabKeys,
  isAlwaysTabRoute,
  isPhoneTabEnabled,
  phoneTabLabel,
  pickOf,
  placePhoneTab,
  resolveMobilePhoneTabs,
  tabItemsFor,
  tabKeyForPath,
  tabPathFor,
} from "./phoneTabs";

describe("phoneTabs", () => {
  it("falls back to the default three when there is no profile or phoneTabs is null", () => {
    expect(resolveMobilePhoneTabs(undefined)).toEqual(DEFAULT_PHONE_TABS);
    expect(resolveMobilePhoneTabs(null)).toEqual(DEFAULT_PHONE_TABS);
    expect(resolveMobilePhoneTabs({ phoneTabs: null, enabledPages: [] })).toEqual(
      DEFAULT_PHONE_TABS,
    );
  });

  it("keeps Work log with the invoicing switch on and skips it otherwise", () => {
    const pick = ["invoicing", "debt", "mortgage"];
    expect(
      resolveMobilePhoneTabs({
        phoneTabs: pick,
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
        employmentType: "employed",
      }),
    ).toEqual(["invoicing", "debt", "mortgage"]);
    expect(
      resolveMobilePhoneTabs({
        phoneTabs: pick,
        enabledPages: ["accounts", "budget", "tax"],
        employmentType: "self-employed",
      }),
    ).toEqual(["budget", "takeHome", "accounts"]);
    expect(
      resolveMobilePhoneTabs({ phoneTabs: pick, enabledPages: [], employmentType: "employed" }),
    ).toEqual(["debt", "mortgage", "budget"]);
    expect(isPhoneTabEnabled([], "invoicing")).toBe(false);
    expect(phoneTabLabel("invoicing")).toBe("Work log");
  });

  it("keeps a saved pick in order when all picked pages are switched on", () => {
    expect(
      resolveMobilePhoneTabs({
        phoneTabs: ["debt", "pension", "mortgage"],
        enabledPages: [],
      }),
    ).toEqual(["debt", "pension", "mortgage"]);
  });

  it("skips switched-off picks and fills gaps from defaults then PHONE_TAB_KEYS", () => {
    // Self Assessment ("tax") is opt-in and off when enabledPages is [].
    expect(
      resolveMobilePhoneTabs({
        phoneTabs: ["tax", "debt", "mortgage"],
        enabledPages: [],
      }),
    ).toEqual(["debt", "mortgage", "budget"]);

    // Retirement follows Pension: when Pension is switched off, both are skipped.
    expect(
      resolveMobilePhoneTabs({
        phoneTabs: ["pension", "retirement", "savings"],
        enabledPages: ["savings", "budget", "mortgage"],
      }),
    ).toEqual(["savings", "budget", "takeHome"]);
  });

  it("falls back past enabledPages when fewer than three pages are switched on", () => {
    expect(
      resolveMobilePhoneTabs({
        phoneTabs: ["debt", "mortgage", "pension"],
        enabledPages: ["savings"],
      }),
      // Only Pay and Savings are on (both defaults); the last slot takes the first default, Budget.
    ).toEqual(["takeHome", "savings", "budget"]);
  });

  it("treats takeHome as always on and Retirement as following Pension", () => {
    expect(isPhoneTabEnabled(["savings"], "takeHome")).toBe(true);
    expect(isPhoneTabEnabled(["savings"], "pension")).toBe(false);
    expect(isPhoneTabEnabled(["savings"], "retirement")).toBe(false);
    expect(isPhoneTabEnabled(["pension"], "retirement")).toBe(true);
    expect(isPhoneTabEnabled([], "tax")).toBe(false);
    expect(isPhoneTabEnabled(["tax"], "tax")).toBe(true);
  });

  it("returns web's short tab labels", () => {
    expect(phoneTabLabel("takeHome")).toBe("Income");
    expect(phoneTabLabel("tax")).toBe("Tax");
    expect(phoneTabLabel("debt")).toBe("Debt");
    expect(phoneTabLabel("mortgage")).toBe("Mortgage");
  });

  it("tabItemsFor keeps TABS identity for defaults and maps custom picks with Home and More", () => {
    expect(tabItemsFor(DEFAULT_PHONE_TABS)).toBe(TABS);
    expect(tabItemsFor(["debt", "pension", "mortgage"]).map((item) => item.key)).toEqual([
      "home",
      "debt",
      "pension",
      "mortgage",
      "more",
    ]);
  });

  it("pickOf keeps switched-off picks visible in the picker", () => {
    expect(pickOf(null)).toEqual(["budget", "takeHome", "savings"]);
    expect(pickOf(["tax", "debt", "mortgage"])).toEqual(["tax", "debt", "mortgage"]);
  });

  it("placePhoneTab replaces a slot or swaps when the page is already in another slot", () => {
    expect(placePhoneTab(["accounts", "budget", "takeHome"], 2, "debt")).toEqual([
      "accounts",
      "budget",
      "debt",
    ]);
    expect(placePhoneTab(["accounts", "budget", "takeHome"], 0, "takeHome")).toEqual([
      "takeHome",
      "budget",
      "accounts",
    ]);
    expect(placePhoneTab(["accounts", "budget", "takeHome"], 1, "budget")).toEqual([
      "accounts",
      "budget",
      "takeHome",
    ]);
  });

  it("tabPathFor: Accounts, Budget and Pay always open as their tab, the others only on the bar", () => {
    const bar = new Set(["debt", "pension", "mortgage"] as const);
    expect(tabPathFor("accounts", bar)).toBe("/accounts");
    expect(tabPathFor("takeHome", bar)).toBe("/pay");
    expect(tabPathFor("debt", bar)).toBe("/debt");
    expect(tabPathFor("savings", bar)).toBeUndefined();
    expect(tabPathFor("tools", bar)).toBeUndefined();
    expect(isAlwaysTabRoute("budget")).toBe(true);
    expect(isAlwaysTabRoute("debt")).toBe(false);
    expect(isAlwaysTabRoute("settings")).toBe(false);
  });
});

describe("an area with its first page on the bar", () => {
  it("areaTabPathFor: its other pages open in the tabs; an area with only a later page there does not", () => {
    const bar = new Set(["budget", "takeHome", "savings"] as const);
    expect(areaTabPathFor("tax", bar)).toBe("/tax");
    expect(areaTabPathFor("pension", bar)).toBe("/pension");
    expect(areaTabPathFor("debt", bar)).toBeUndefined();
    // No tab route of their own.
    expect(areaTabPathFor("business", bar)).toBeUndefined();
    expect(areaTabPathFor("mortgage-estimates", new Set(["debt"] as const))).toBeUndefined();
    expect(areaTabPathFor("retirement", new Set(["pension"] as const))).toBeUndefined();
  });

  it("barPlaceFor: a page marks its own tab, else its area's first page's, else none", () => {
    expect(barPlaceFor("savings", TABS)).toEqual({ key: "savings", atRoot: true });
    expect(barPlaceFor("pension", TABS)).toEqual({ key: "savings", atRoot: false });
    expect(barPlaceFor("tax", TABS)).toEqual({ key: "taxAndPay", atRoot: false });
    expect(barPlaceFor("debt", TABS)).toEqual({ key: "", atRoot: false });
    expect(barPlaceFor("accounts", TABS)).toEqual({ key: "", atRoot: false });
    const picked = tabItemsFor(["pension", "mortgage", "takeHome"]);
    expect(barPlaceFor("pension", picked)).toEqual({ key: "pension", atRoot: true });
    expect(barPlaceFor("retirement", picked).key).toBe("");
  });
});

describe("tabKeyForPath", () => {
  it.each([
    ["/accounts", "accounts"],
    ["/accounts/history", "accounts"],
    ["/pay", "takeHome"],
    ["/invoicing", "invoicing"],
    ["/mortgage", "mortgage"],
  ])("%s is on the %s tab", (path, key) => {
    expect(tabKeyForPath(path)).toBe(key);
  });

  it.each(["/", "/more", "/page/debt", "/settings", "/payments"])(
    "%s is on no page's tab",
    (path) => {
      expect(tabKeyForPath(path)).toBeUndefined();
    },
  );
});

describe("enabledPhoneTabKeys", () => {
  it("with nothing stored: the default pages and Pay, with no Self Assessment or Work log", () => {
    expect(enabledPhoneTabKeys(null)).toEqual([
      "accounts",
      "budget",
      "takeHome",
      "savings",
      "pension",
      "retirement",
      "debt",
      "mortgage",
    ]);
  });

  it("follows the switched-on pages and the invoicing switch", () => {
    expect(
      enabledPhoneTabKeys({ enabledPages: ["budget", "tax"], employmentType: "self-employed" }),
    ).toEqual(["budget", "takeHome", "tax"]);
    expect(
      enabledPhoneTabKeys({ enabledPages: ["accounts", "invoicing"], employmentType: "employed" }),
    ).toEqual(["accounts", "takeHome", "invoicing"]);
  });

  it("skips a saved tab that is only for the UK outside it, and offers none", () => {
    const profile = {
      phoneTabs: ["pension", "debt", "savings"],
      enabledPages: ["accounts", "budget", "debt", "savings", "pension", "tax"],
    };
    expect(resolveMobilePhoneTabs({ ...profile, country: "GB" })).toEqual([
      "pension",
      "debt",
      "savings",
    ]);
    expect(resolveMobilePhoneTabs({ ...profile, country: "IE" })).toEqual([
      "debt",
      "savings",
      "budget",
    ]);
    const offered = enabledPhoneTabKeys({ ...profile, country: "IE" });
    expect(offered).not.toContain("tax");
    expect(offered).not.toContain("pension");
  });
});

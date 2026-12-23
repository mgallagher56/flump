import { describe, expect, it } from "vite-plus/test";
import {
  AREA_PLACE,
  areaOfKey,
  chosenSwitches,
  DEFAULT_ENABLED_PAGES,
  explicitEnabledPages,
  FEATURE_SWITCH_GROUPS,
  isEnabledKey,
  isPageEnabled,
  openSettingsSwitches,
  openSwitchGroups,
  OWN_PAGE_KEYS,
  PAGE_AREA,
  PAGE_KEYS,
  QUICK_ACTION_PLACE,
  sectionSwitchUpdate,
  withSectionSwitches,
} from "./areas.js";
import { FEATURE_KEYS } from "./features.js";
import { SETTINGS_SWITCH_KEYS } from "./intro.js";
import { QUICK_ACTION_KEYS } from "./quick-actions.js";

describe("the list of areas", () => {
  it("gives every area that has a switch a way back in Settings", () => {
    const named = FEATURE_KEYS.flatMap((area) => {
      const place = AREA_PLACE[area];
      return "key" in place ? [place.key] : [];
    });
    // Landlord is part of the mortgage area, so no area names it; it is still in Settings.
    expect(new Set([...named, "landlord"])).toEqual(new Set(SETTINGS_SWITCH_KEYS));
  });

  it("leaves no page off by default without a switch to bring it back", () => {
    for (const key of PAGE_KEYS) {
      const place = AREA_PLACE[PAGE_AREA[key]];
      expect([key, "key" in place || DEFAULT_ENABLED_PAGES.includes(key)]).toEqual([key, true]);
    }
  });

  it("agrees with itself on which area a switch belongs to", () => {
    const switches = FEATURE_KEYS.flatMap((area) => {
      const place = AREA_PLACE[area];
      return place.kind === "switch" ? [[area, areaOfKey(place.key)]] : [];
    });
    expect(switches.length).toBeGreaterThan(0);
    expect(switches).toEqual(switches.map(([area]) => [area, area]));
    expect(areaOfKey("landlord")).toBe("mortgage");
    expect(areaOfKey("retirement")).toBe("retirement");
    expect(areaOfKey("takeHome")).toBeUndefined();
  });

  it("gives every quick action a page", () => {
    expect(Object.keys(QUICK_ACTION_PLACE).sort()).toEqual([...QUICK_ACTION_KEYS].sort());
  });
});

describe("what is on", () => {
  it.each([[[]], [null], [undefined]])("reads %j as the default set", (stored) => {
    expect(explicitEnabledPages(stored)).toEqual([
      "accounts",
      "budget",
      "debt",
      "savings",
      "pension",
      "mortgage",
    ]);
    expect(isPageEnabled(stored, "budget")).toBe(true);
    for (const key of ["tax", "landlord", "invoicing", "splitCosts", "business"] as const) {
      expect([key, isPageEnabled(stored, key)]).toEqual([key, false]);
    }
  });

  it("reads a stored list as it is", () => {
    expect(isPageEnabled(["budget", "tax"], "tax")).toBe(true);
    expect(isPageEnabled(["budget"], "tax")).toBe(false);
    expect(isPageEnabled(["budget"], "debt")).toBe(false);
    expect(isPageEnabled(["budget", "splitCosts"], "splitCosts")).toBe(true);
  });

  it("shows Retirement wherever Pension shows, whatever is stored for it", () => {
    expect(OWN_PAGE_KEYS).not.toContain("retirement");
    expect(isPageEnabled([], "retirement")).toBe(true);
    expect(isPageEnabled(["accounts", "pension"], "retirement")).toBe(true);
    expect(isPageEnabled(["accounts", "retirement"], "retirement")).toBe(false);
  });
});

describe("which switches are offered", () => {
  it("offers all but Group expenses and Business while the areas are unknown", () => {
    expect(openSettingsSwitches(null)).toEqual([
      "debt",
      "pension",
      "tax",
      "mortgage",
      "landlord",
      "invoicing",
    ]);
  });

  it("offers each by its own area, keeping the order", () => {
    const noMortgage = FEATURE_KEYS.filter((key) => key !== "mortgage" && key !== "workLog");
    expect(openSettingsSwitches(noMortgage)).toEqual([
      "debt",
      "pension",
      "tax",
      "splitCosts",
      "business",
    ]);
    expect(openSettingsSwitches(FEATURE_KEYS)).toEqual(SETTINGS_SWITCH_KEYS);
    expect(openSettingsSwitches(["splitCosts", "debt"])).toEqual(["debt", "splitCosts"]);
    expect(openSettingsSwitches(["business"])).toEqual(["business"]);
    expect(openSettingsSwitches(["retirement"])).toEqual([]);
  });

  it("leaves out Pension, Self Assessment and landlord outside the UK", () => {
    expect(openSettingsSwitches(FEATURE_KEYS, "IE")).toEqual([
      "debt",
      "mortgage",
      "invoicing",
      "splitCosts",
      "business",
    ]);
  });
});

describe("changing switches", () => {
  it("writes the default set out before the first change", () => {
    expect(withSectionSwitches([], { landlord: true })).toEqual([
      ...DEFAULT_ENABLED_PAGES,
      "landlord",
    ]);
  });

  it("sets each named switch and keeps every other key as it was", () => {
    expect(
      withSectionSwitches(["accounts", "mortgage", "budget", "tax"], {
        tax: false,
        mortgage: false,
        invoicing: true,
      }),
    ).toEqual(["accounts", "budget", "invoicing"]);
    expect(withSectionSwitches(["accounts", "landlord"], { tax: true })).toEqual([
      "accounts",
      "landlord",
      "tax",
    ]);
    expect(withSectionSwitches(["tax", "budget"], { tax: true })).toEqual(["budget", "tax"]);
  });

  it("shows or hides a page's Home section with it, and never brings back a hidden one", () => {
    const profile = { enabledPages: ["accounts"], dashboardWidgets: ["budget"] };
    expect(sectionSwitchUpdate(profile, { debt: true })).toEqual({
      enabledPages: ["accounts", "debt"],
      dashboardWidgets: ["budget", "debt"],
    });
    expect(sectionSwitchUpdate({ ...profile, dashboardWidgets: [] }, { debt: true })).toEqual({
      enabledPages: ["accounts", "debt"],
      dashboardWidgets: ["debt"],
    });
    expect(sectionSwitchUpdate(profile, { invoicing: true, splitCosts: true })).toEqual({
      enabledPages: ["accounts", "invoicing", "splitCosts"],
    });
    expect(sectionSwitchUpdate({ enabledPages: ["accounts"] }, { debt: true })).toEqual({
      enabledPages: ["accounts", "debt"],
    });
  });
});

describe("chosenSwitches", () => {
  const enabledPages = ["accounts", "pension", "mortgage", "splitCosts"];

  it("is the switches the stored list holds, less its pages", () => {
    expect(chosenSwitches({ enabledPages, country: "GB" })).toEqual([
      "pension",
      "mortgage",
      "splitCosts",
    ]);
    expect(chosenSwitches({})).toEqual([]);
  });

  it("leaves out a stored default the person's country does not have", () => {
    expect(chosenSwitches({ enabledPages, country: "IE" })).not.toContain("pension");
  });

  it("keeps a UK switch the person chose before they moved", () => {
    expect(chosenSwitches({ enabledPages: ["tax", "landlord"], country: "IE" })).toEqual([
      "tax",
      "landlord",
    ]);
  });
});

describe("the What you use groups", () => {
  it("hold every switch once", () => {
    const keys = FEATURE_SWITCH_GROUPS.flatMap(({ switches }) => [...switches]);
    expect([...keys].sort()).toEqual([...SETTINGS_SWITCH_KEYS, "partner"].sort());
  });

  it("leave out what is not open to the person, and a group left with none", () => {
    expect(openSwitchGroups(["debt"], "GB")).toEqual([
      { key: "money", switches: ["debt"] },
      { key: "people", switches: ["partner"] },
    ]);
    // Unknown flags: every switch but the one offered only once its area is known to be open.
    expect(openSwitchGroups(null, "GB").at(-1)).toEqual({ key: "people", switches: ["partner"] });
  });
});

describe("isEnabledKey", () => {
  it("takes a page or a switch, and nothing else", () => {
    // "accounts" is a page with no switch of its own; "splitCosts" is a switch and not a page.
    expect(isEnabledKey("accounts")).toBe(true);
    expect(isEnabledKey("splitCosts")).toBe(true);
    expect(isEnabledKey("settings")).toBe(false);
    expect(isEnabledKey("")).toBe(false);
  });
});

describe("chosenSwitches with no saved list", () => {
  it("is empty", () => {
    expect(chosenSwitches({})).toEqual([]);
    expect(chosenSwitches({ enabledPages: null })).toEqual([]);
  });
});

describe("the tour's screens when one area is open", () => {
  it.each([
    ["pay", "pay"],
    ["budget", "budget"],
    ["debt", "debt"],
    ["savings", "savings"],
    // The accounts screen shows the accounts list, whose area has a name of its own.
    ["accountsList", "accounts"],
  ] as const)("with only %s open, shows only the %s screen", (area, screen) => {
    expect(openTourAreas([area])).toEqual([screen]);
  });
});

// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  ALL_DASHBOARD_WIDGET_KEYS,
  ALL_PAGE_KEYS,
  APP_PAGES,
  DEFAULT_DASHBOARD_WIDGETS,
  DEFAULT_ENABLED_PAGES,
  FOLLOWING_PAGE_KEYS,
  isPageEnabled,
  OPT_IN_PAGE_KEYS,
  explicitEnabledPages,
  SECTION_ONLY_KEYS,
  stripRetiredKeys,
  withSectionSwitches,
} from "./pageConfig";

describe("opt-in modules (Self Assessment)", () => {
  it("keeps tax out of the defaults but in the full list", () => {
    // The landlord and invoicing section switches are opt-in too (owner, 16 Dec 2026).
    expect(OPT_IN_PAGE_KEYS).toEqual(["tax", "landlord", "invoicing"]);
    expect(DEFAULT_ENABLED_PAGES).not.toContain("tax");
    expect(DEFAULT_DASHBOARD_WIDGETS).not.toContain("tax");
    expect(ALL_PAGE_KEYS).toContain("tax");
  });

  it("treats a stored empty list as the defaults, and honours an explicit opt-in", () => {
    expect(isPageEnabled([], "tax")).toBe(false);
    expect(isPageEnabled([], "budget")).toBe(true);
    expect(isPageEnabled(["budget", "tax"], "tax")).toBe(true);
    expect(isPageEnabled(["budget"], "tax")).toBe(false);
  });
});

describe("retired module keys", () => {
  it("no longer lists forecast as a module", () => {
    expect(ALL_PAGE_KEYS as Array<string>).not.toContain("forecast");
    expect(DEFAULT_ENABLED_PAGES as Array<string>).not.toContain("forecast");
  });

  it("strips forecast from stored lists", () => {
    expect(stripRetiredKeys(["accounts", "forecast", "tax"])).toEqual(["accounts", "tax"]);
  });
});

describe("modules that follow another page (owner, 20 Nov 2026: Retirement open to everyone, superseding RD9)", () => {
  it("never offers Retirement as a toggle, and shows it wherever Pension shows", () => {
    expect(FOLLOWING_PAGE_KEYS).toEqual({ retirement: "pension" });
    for (const list of [
      ALL_PAGE_KEYS,
      ALL_DASHBOARD_WIDGET_KEYS,
      DEFAULT_ENABLED_PAGES,
      DEFAULT_DASHBOARD_WIDGETS,
    ]) {
      expect(list).not.toContain("retirement");
    }
    // Nothing stored: the default set, which includes Pension.
    expect(isPageEnabled([], "retirement")).toBe(true);
    expect(isPageEnabled(null, "retirement")).toBe(true);
    expect(isPageEnabled(["accounts", "pension"], "retirement")).toBe(true);
    expect(isPageEnabled(["accounts"], "retirement")).toBe(false);
  });

  it("keeps the key and its page config, so stored profiles still parse", () => {
    expect(APP_PAGES.retirement.route).toBe("/app/retirement");
  });
});

describe("section switches that are not pages (owner, 16 Dec 2026)", () => {
  it("are landlord and invoicing, opt-in, with no page or dashboard section", () => {
    expect(SECTION_ONLY_KEYS).toEqual(["landlord", "invoicing"]);
    expect(isPageEnabled([], "landlord")).toBe(false);
    expect(isPageEnabled(null, "invoicing")).toBe(false);
    expect(isPageEnabled(["budget", "invoicing"], "invoicing")).toBe(true);
    expect(ALL_PAGE_KEYS as Array<string>).not.toContain("invoicing");
    expect(ALL_PAGE_KEYS as Array<string>).not.toContain("landlord");
  });

  it("expands nothing stored to the default pages before a switch changes", () => {
    expect(explicitEnabledPages([])).toEqual(DEFAULT_ENABLED_PAGES);
    expect(explicitEnabledPages(null)).toEqual(DEFAULT_ENABLED_PAGES);
    expect(explicitEnabledPages(["budget"])).toEqual(["budget"]);
    // Nothing stored, landlord on: the defaults stay on and landlord is added at the end.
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
    // A switch left out of the choices keeps its stored value.
    expect(withSectionSwitches(["accounts", "landlord"], { tax: true })).toEqual([
      "accounts",
      "landlord",
      "tax",
    ]);
    // Already on and chosen on: listed once.
    expect(withSectionSwitches(["tax", "budget"], { tax: true })).toEqual(["budget", "tax"]);
  });
});

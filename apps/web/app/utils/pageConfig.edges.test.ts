// @vitest-environment node
import { DEFAULT_ENABLED_PAGES, OWN_PAGE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  ALL_DASHBOARD_WIDGET_KEYS,
  APP_PAGES,
  DEFAULT_DASHBOARD_WIDGETS,
  isDashboardWidgetKey,
} from "./pageConfig";

describe("page config lookups", () => {
  it("gives every page a config that names its own key and an app route", () => {
    for (const [key, config] of Object.entries(APP_PAGES)) {
      expect(config.key).toBe(key);
      expect(config.route.startsWith("/app/")).toBe(true);
      expect(config.label.length).toBeGreaterThan(0);
    }
  });

  it("offers every toggleable page but Accounts as a dashboard section, and the defaults as default sections", () => {
    // Accounts is the data every area reads and writes, not a section (owner, 12 Dec 2026).
    expect(ALL_DASHBOARD_WIDGET_KEYS).toEqual(OWN_PAGE_KEYS.filter((k) => k !== "accounts"));
    expect(DEFAULT_DASHBOARD_WIDGETS).toEqual(
      DEFAULT_ENABLED_PAGES.filter((k) => k !== "accounts"),
    );
    expect(DEFAULT_DASHBOARD_WIDGETS).toContain("budget");
    expect(isDashboardWidgetKey("accounts")).toBe(false);
    expect(isDashboardWidgetKey("debt")).toBe(true);
    expect(isDashboardWidgetKey("forecast")).toBe(false);
  });
});

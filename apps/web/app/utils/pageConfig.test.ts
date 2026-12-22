// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  ALL_DASHBOARD_WIDGET_KEYS,
  APP_PAGES,
  DEFAULT_DASHBOARD_WIDGETS,
  stripRetiredKeys,
} from "./pageConfig";

describe("Home sections", () => {
  it("never offers Retirement (it follows Pension), and leaves Self Assessment out of the defaults", () => {
    expect(ALL_DASHBOARD_WIDGET_KEYS).not.toContain("retirement");
    expect(ALL_DASHBOARD_WIDGET_KEYS).toContain("tax");
    expect(DEFAULT_DASHBOARD_WIDGETS).not.toContain("tax");
  });

  it("keeps Retirement's page config, so stored profiles still parse", () => {
    expect(APP_PAGES.retirement.route).toBe("/app/retirement");
  });
});

describe("retired module keys", () => {
  it("strips forecast from stored lists", () => {
    expect(stripRetiredKeys(["accounts", "forecast", "tax"])).toEqual(["accounts", "tax"]);
  });
});

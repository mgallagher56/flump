import { FEATURE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  isFeatureOn,
  openSectionSwitches,
  openSettingsSwitches,
  openTourAreas,
  pageFeatureOf,
  shownPages,
} from "./rollout";

describe("rollout flags in the web app", () => {
  it("counts every area as on while the flags are unknown", () => {
    expect(FEATURE_KEYS.every((key) => isFeatureOn(null, key))).toBe(true);
    expect(shownPages(["budget", "tax", "custom"], null)).toEqual(["budget", "tax", "custom"]);
  });

  it("shows a chosen page only while its area is on, and passes other keys through", () => {
    const open = FEATURE_KEYS.filter((key) => key !== "selfAssessment" && key !== "debt");
    expect(shownPages(["budget", "tax", "debt", "custom"], open)).toEqual(["budget", "custom"]);
    expect(isFeatureOn(open, "debt")).toBe(false);
  });

  it("names each page's flag and none for a key that is not a page", () => {
    expect(pageFeatureOf("tax")).toBe("selfAssessment");
    expect(pageFeatureOf("accounts")).toBe("accountsList");
    expect(pageFeatureOf("takeHome")).toBeUndefined();
  });
});

describe("the intro's screens and switches by area", () => {
  it("offers every tour screen and switch while the flags are unknown", () => {
    expect(openTourAreas(null)).toEqual(["pay", "budget", "debt", "savings", "accounts"]);
    expect(openSectionSwitches(null)).toEqual(["tax", "mortgage", "landlord", "invoicing"]);
  });

  it("leaves out a screen or switch whose area is closed, keeping the order", () => {
    const open = FEATURE_KEYS.filter((key) => key !== "debt" && key !== "accountsList");
    expect(openTourAreas(open)).toEqual(["pay", "budget", "savings"]);
    // Landlord and mortgage share the mortgage area; invoicing is Work log's.
    const noMortgage = FEATURE_KEYS.filter((key) => key !== "mortgage" && key !== "workLog");
    expect(openSectionSwitches(noMortgage)).toEqual(["tax"]);
    expect(openSectionSwitches(["pay", "budget"])).toEqual([]);
  });
});

describe("Settings' switches", () => {
  it("adds Cards and loans and Pension to the tour's four, each by its own area", () => {
    expect(openSettingsSwitches(null)).toEqual([
      "debt",
      "pension",
      "tax",
      "mortgage",
      "landlord",
      "invoicing",
    ]);
    expect(openSettingsSwitches(["debt"])).toEqual(["debt"]);
    expect(openSettingsSwitches(["pension"])).toEqual(["pension"]);
    expect(openSettingsSwitches(["retirement"])).toEqual([]);
  });

  it("leaves Pension out outside the UK and keeps Cards and loans", () => {
    expect(openSettingsSwitches(null, "IE")).toEqual(["debt", "mortgage", "invoicing"]);
  });
});

describe("the intro's switches by country", () => {
  it("leaves out Self Assessment and landlord outside the UK", () => {
    expect(openSectionSwitches(null, "IE")).toEqual(["mortgage", "invoicing"]);
    expect(openSectionSwitches(null, "GB")).toEqual(["tax", "mortgage", "landlord", "invoicing"]);
  });
});

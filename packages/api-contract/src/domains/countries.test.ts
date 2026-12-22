import { describe, expect, it } from "vite-plus/test";
import {
  COUNTRIES,
  COUNTRY_CODES,
  featureAllowedInCountry,
  sectionSwitchAllowedInCountry,
  UK_ONLY_FEATURES,
} from "./countries.js";
import { FEATURE_KEYS } from "./features.js";
import { SETTINGS_SWITCH_KEYS } from "./intro.js";

describe("countries", () => {
  it("gives every known country a currency, and only the UK the UK rules", () => {
    for (const code of COUNTRY_CODES) {
      expect(COUNTRIES[code].currency).toMatch(/^[A-Z]{3}$/);
    }
    expect(COUNTRY_CODES.filter((code) => COUNTRIES[code].ukRules)).toEqual(["GB"]);
  });

  it("opens every area in the UK, and keeps UK-only areas closed elsewhere", () => {
    for (const key of FEATURE_KEYS) {
      expect(featureAllowedInCountry(key, "GB")).toBe(true);
      expect(featureAllowedInCountry(key, "IE")).toBe(!UK_ONLY_FEATURES.includes(key));
    }
  });

  it("closes the new areas built on UK rules outside the UK", () => {
    expect(featureAllowedInCountry("taxPot", "IE")).toBe(false);
    expect(featureAllowedInCountry("helpSignposts", "IE")).toBe(false);
    expect(featureAllowedInCountry("overpayBesidePension", "IE")).toBe(false);
    expect(featureAllowedInCountry("allowances", "IE")).toBe(false);
  });

  it("treats an unknown stored country as the UK", () => {
    expect(featureAllowedInCountry("selfAssessment", "ZZ")).toBe(true);
  });
});

describe("section switches by country", () => {
  it("offers every switch in the UK", () => {
    expect(SETTINGS_SWITCH_KEYS.filter((k) => !sectionSwitchAllowedInCountry(k, "GB"))).toEqual([]);
    expect(SETTINGS_SWITCH_KEYS.filter((k) => !sectionSwitchAllowedInCountry(k, null))).toEqual([]);
  });

  it("leaves out pension, Self Assessment and landlord elsewhere, and keeps the rest", () => {
    expect(
      new Set(SETTINGS_SWITCH_KEYS.filter((k) => !sectionSwitchAllowedInCountry(k, "IE"))),
    ).toEqual(new Set(["landlord", "pension", "tax"]));
  });
});

import { describe, expect, it } from "vite-plus/test";
import { COUNTRIES, COUNTRY_CODES, isCountryCode, usesUkRules } from "./countries.js";

describe("usesUkRules", () => {
  it("is true in the UK and false in Ireland", () => {
    expect(usesUkRules("GB")).toBe(true);
    expect(usesUkRules("IE")).toBe(false);
  });

  it.each([null, undefined, "", "ZZ"])("reads no known country (%s) as the UK", (country) => {
    expect(usesUkRules(country)).toBe(true);
  });

  it("follows the country table for every country", () => {
    for (const code of COUNTRY_CODES) {
      expect(isCountryCode(code)).toBe(true);
      expect(usesUkRules(code)).toBe(COUNTRIES[code].ukRules);
    }
  });
});

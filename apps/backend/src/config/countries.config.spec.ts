import { describe, expect, it } from "vite-plus/test";
import { isValidOpenCountries, openCountries } from "./countries.config";

describe("openCountries", () => {
  it("is the UK alone when unset or blank", () => {
    expect(openCountries({})).toEqual(["GB"]);
    expect(openCountries({ OPEN_COUNTRIES: " " })).toEqual(["GB"]);
  });

  it("adds the listed countries, in any case and spacing, and always keeps the UK", () => {
    expect(openCountries({ OPEN_COUNTRIES: " ie " })).toEqual(["GB", "IE"]);
    expect(openCountries({ OPEN_COUNTRIES: "IE,GB" })).toEqual(["GB", "IE"]);
  });

  it("is checked at boot against the known codes", () => {
    expect(isValidOpenCountries("IE")).toBe(true);
    expect(isValidOpenCountries("")).toBe(true);
    expect(isValidOpenCountries("IE,FR")).toBe(false);
  });
});

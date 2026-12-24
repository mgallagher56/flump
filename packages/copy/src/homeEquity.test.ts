import { describe, expect, it } from "vite-plus/test";
import { homeEquityBarValue } from "./homeEquity.js";

describe("the home value over the equity bar", () => {
  it.each([
    [false, false, "Home value £240,000, as you last saved it"],
    [true, false, "Property value £240,000, as you last saved it"],
    [false, true, "Your share of the home value, £240,000, as you last saved it"],
    [true, true, "Your share of the property value, £240,000, as you last saved it"],
  ])("property %s, share %s", (isProperty, isShare, words) => {
    expect(homeEquityBarValue("£240,000", { isProperty, isShare })).toBe(words);
  });
});

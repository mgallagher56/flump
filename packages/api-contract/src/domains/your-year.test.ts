import { describe, expect, it } from "vite-plus/test";
import {
  isYourYearPart,
  shownYourYearParts,
  withYourYearPart,
  YOUR_YEAR_PARTS,
} from "./your-year.js";

describe("the parts of Your year", () => {
  it("shows every part until one is hidden, and ignores a key it does not know", () => {
    expect(shownYourYearParts(null)).toEqual([...YOUR_YEAR_PARTS]);
    expect(shownYourYearParts([])).toEqual([...YOUR_YEAR_PARTS]);
    expect(shownYourYearParts(["owe", "later"])).toEqual(["netWorth", "own", "accounts", "years"]);
  });

  it("hides and shows one part, keeping the others as they were", () => {
    expect(withYourYearPart(undefined, "years", false)).toEqual(["years"]);
    expect(withYourYearPart(["years"], "own", false)).toEqual(["own", "years"]);
    expect(withYourYearPart(["own", "years"], "own", true)).toEqual(["years"]);
  });

  it("knows its own keys only", () => {
    expect(isYourYearPart("own")).toBe(true);
    expect(isYourYearPart("goals")).toBe(false);
    expect(isYourYearPart(1)).toBe(false);
  });
});

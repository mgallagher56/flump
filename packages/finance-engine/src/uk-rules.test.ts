import { describe, expect, it } from "vite-plus/test";
import { usesUkRules } from "./uk-rules.js";

describe("usesUkRules", () => {
  it.each([
    ["GB", true],
    ["IE", false],
    ["ZZ", true],
    ["", true],
    [null, true],
    [undefined, true],
  ])("%s: %s", (country, expected) => {
    expect(usesUkRules(country)).toBe(expected);
  });
});

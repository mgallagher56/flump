import { describe, expect, test } from "bun:test";
import { colourReference } from "./colourReference";

/**
 * The token-reference check both generators use (generate-grain-tiles.ts and
 * apps/marketing/scripts/generate-app-orbs.ts). Plain prefix and suffix checks replaced a regex
 * that Semgrep flagged for catastrophic backtracking, so the accepted shapes are pinned here.
 */
describe("colourReference", () => {
  test("accepts a colour reference and returns its path", () => {
    expect(colourReference("{colors.mint.950}")).toBe("mint.950");
    expect(colourReference("{colors.teal}")).toBe("teal");
  });

  test("rejects plain colours and other shapes", () => {
    for (const value of [
      "#f8fcfa",
      "rgba(0, 0, 0, 0.03)",
      "{colors.}",
      "{colors.mint.950",
      "colors.mint.950}",
      "{spacing.4}",
      " {colors.mint.950}",
      "{colors.mint.950} ",
      "",
    ]) {
      expect(colourReference(value)).toBeUndefined();
    }
  });

  test("stays fast on long hostile input", () => {
    const start = performance.now();
    expect(colourReference(`{colors.${"a.".repeat(100_000)}`)).toBeUndefined();
    expect(performance.now() - start).toBeLessThan(50);
  });
});

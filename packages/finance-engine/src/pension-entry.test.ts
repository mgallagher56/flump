// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

// Loaded whole, so the entry can be compared export by export with the root and the page.
const root = await import("./index.js");
const entry = await import("./pension-entry.js");
const page = await import("./pension-page.js");

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    const target = m[1];
    if (target) {
      reach(resolve(dirname(file), target.replace(/\.js$/, ".ts")), seen);
    }
  }
  return seen;
}

describe("the pension entry", () => {
  // Ruling 1 (E12 S12): the contribution what-if runs on the take-home core, so the phone bundles
  // neither the vector catalogue nor its sign-off check.
  it("reaches the take-home core but no vector catalogue, sign-off check or labelled take-home", () => {
    const files = [...reach(resolve(__dirname, "pension-entry.ts"))];
    expect(files.some((f) => f.endsWith("/pension-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/uk-take-home-core.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/uk-what-if-core.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-what-if.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/marginal-rate.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/retirement.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("the package root hands out the entry's functions", () => {
    expect(root.selectContributionChange).toBe(page.selectContributionChange);
    expect(entry.selectContributionChange).toBe(page.selectContributionChange);
    expect(entry.MAX_CONTRIBUTION_PERCENT).toBe(40);
  });

  it("exports what the mobile Pension and Retirement screens use", () => {
    for (const name of [
      "selectPensionPageFromRows",
      "selectContributionChange",
      "pensionPagePots",
      "savedContributionFacts",
      "contributionSliderHelper",
      "contributionRateText",
      "contributionPercentHint",
      "contributionMonthlyHint",
      "contributionMonthlyFromPercent",
      "pensionDetailsSaveBody",
      "trapContributionPercent",
      "taxTrapContributionSentence",
      "pensionZoneSummary",
      "formatFigureWorking",
    ] satisfies Array<keyof typeof entry>) {
      expect(typeof entry[name]).toBe("function");
    }
  });
});

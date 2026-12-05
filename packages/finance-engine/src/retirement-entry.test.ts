// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

// Loaded whole, so the entry can be compared export by export with the root and the page.
const root = await import("./index.js");
const entry = await import("./retirement-entry.js");
const page = await import("./retirement-page.js");
const pensionPage = await import("./pension-page.js");
const phrases = await import("./contribution-phrases.js");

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

describe("the retirement entry", () => {
  // Measured on 4 December 2026 (plan 9.10f): the retirement engine, its input builder and its
  // income tax reach none of the seven. The contribution helpers come from contribution-phrases.ts,
  // so the entry does not reach the Pension page and, through it, the take-home what-if.
  it("reaches the page and the retirement engine but none of the seven files it must not", () => {
    const files = [...reach(resolve(__dirname, "retirement-entry.ts"))];
    expect(files.some((f) => f.endsWith("/retirement-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/retirement.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/retirement-tax.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/contribution-phrases.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-what-if.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/pension-page.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
  });

  it("the page's rules come only through this entry, and shared functions are the root's", () => {
    // Kept off the root so web's shared engine chunk, loaded by every route, does not carry them.
    expect("selectRetirementPage" in root).toBe(false);
    expect("selectRetirementScenario" in root).toBe(false);
    expect(entry.formatEstimate).toBe(root.formatEstimate);
    expect(entry.selectRetirementPage).toBe(page.selectRetirementPage);
    expect(entry.retirementPlanSaveBody).toBe(page.retirementPlanSaveBody);
    expect(root.calculateRetirementPlan).toBe(entry.calculateRetirementPlan);
    expect(pensionPage.contributionSliderHelper).toBe(phrases.contributionSliderHelper);
    expect(pensionPage.contributionMonthlyHint).toBe(phrases.contributionMonthlyHint);
    expect(pensionPage.contributionInputMax).toBe(phrases.contributionInputMax);
    expect(root.contributionSliderHelper).toBe(entry.contributionSliderHelper);
    expect(entry.MAX_CONTRIBUTION_PERCENT).toBe(40);
    expect(pensionPage.MAX_CONTRIBUTION_PERCENT).toBe(40);
    expect("PLAN_TO_AGE_LABEL" in root).toBe(false);
    expect(entry.PLAN_TO_AGE_LABEL).toBe(page.PLAN_TO_AGE_LABEL);
    expect(entry.PLAN_TO_AGE_HELPER).toBe(page.PLAN_TO_AGE_HELPER);
    expect(entry.UNTIL_AGE_PREFIX).toBe(page.UNTIL_AGE_PREFIX);
    expect(entry.untilAgeText).toBe(page.untilAgeText);
  });

  it("exports what the mobile Retirement screen uses", () => {
    for (const name of [
      "retirementArgsFromRows",
      "selectRetirementPage",
      "selectRetirementScenario",
      "retirementPlanSaveBody",
      "retirementPlanFormSeed",
      "unusedPensionSavingsLines",
      "unusedPensionSavingsNotice",
      "selfEmployedPensionLines",
      "potChartRows",
      "potChartSummary",
      "contributionSliderHelper",
      "contributionInputMax",
      "calculateRetirementPlan",
      "buildRetirementPlanInput",
      "roundEstimate",
    ] as const) {
      expect(typeof entry[name]).toBe("function");
    }
  });
});

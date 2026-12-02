// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as entry from "./mortgage-entry.js";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] as string).replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the mortgage entry", () => {
  it("reaches the page and the mortgage maths but no vector, sign-off check or payoff schedule", () => {
    const files = [...reach(resolve(__dirname, "mortgage-entry.ts"))];
    expect(files.some((f) => f.endsWith("/mortgage-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/mortgage.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("debt-payoff.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("debt-payoff-student-loan.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("exports what the mobile Mortgage screen uses", () => {
    for (const name of [
      "selectMortgagePageFromRows",
      "selectMortgagePage",
      "selectRateChange",
      "roundRateChange",
      "rateChangeTermMonths",
      "monthlyMortgagePayment",
      "fixedRateEndSentence",
      "formatDuration",
      "formatYearsLeft",
      "formatIsoMonthYear",
      "formatRate",
      "rateFractionDigits",
      "ltvFractionDigits",
      "estimateHomeEquity",
      "simulateMortgageOverpayment",
      "calculateMortgageCostSummary",
      "fixedRateEnd",
      "selectOverpayment",
      "scenarioMonthlyPayment",
      "roundEstimate",
    ]) {
      expect(typeof (entry as Record<string, unknown>)[name]).toBe("function");
    }
  });
});

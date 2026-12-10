// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

// Loaded whole, so the entry can be compared export by export with the root and the page.
const root = await import("./index.js");
const entry = await import("./savings-entry.js");
const page = await import("./savings-page.js");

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

describe("the savings entry", () => {
  it("reaches the page but no take-home, vector, sign-off or retirement file", () => {
    const files = [...reach(resolve(__dirname, "savings-entry.ts"))];
    expect(files.some((f) => f.endsWith("/savings-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/real-rate.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.filter((f) => /take-home|what-if/.test(f))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => /signoff/.test(f))).toBe(false);
    expect(files.some((f) => f.endsWith("/retirement.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("the package root hands out the entry's functions", () => {
    expect(root.selectSavingsPageFromRows).toBe(page.selectSavingsPageFromRows);
    expect(entry.selectSavingsPageFromRows).toBe(page.selectSavingsPageFromRows);
    expect(root.calculateRealRate(0.041, 0.02)).toBeCloseTo(1.041 / 1.02 - 1, 12);
    expect(entry.TODAYS_MONEY_INFLATION).toBe(2);
  });

  it("exports what the mobile Savings screen uses", () => {
    for (const name of [
      "selectSavingsPageFromRows",
      "selectSavingsForecast",
      "depositOutcome",
      "depositReachedBy",
      "defaultDepositTarget",
      "selectRecordedReturns",
      "savingsZoneSummary",
      "payRiseYearly",
      "formatSavingsDuration",
      "formatSavingsYears",
      "roundEstimate",
      "formatEstimate",
      "getUkTaxYearContext",
      "formatFigureWorking",
    ] satisfies Array<keyof typeof entry>) {
      expect(typeof entry[name]).toBe("function");
    }
  });
});

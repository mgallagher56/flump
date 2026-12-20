// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";
import * as entry from "./mortgage-entry.js";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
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
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("exports what the mobile Mortgage screen uses", () => {
    for (const name of [
      // "Your recorded balances" (E30 v2 V3 on the phone).
      "selectMortgageHistory",
      "mortgageHistoryMonthName",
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

// The marketing site imports the engine's root, so a module-level side effect in a page module
// rides into every marketing page (PR 1008: 47 bytes gzipped from two module-level formatters).
describe("the page modules have no module-level side effects", () => {
  it.each(["mortgage-page.ts", "debt-page.ts", "round-estimate.ts"])(
    "%s builds nothing with new at module level",
    (file) => {
      const source = readFileSync(resolve(__dirname, file), "utf8");
      const topLevelNew = source
        .split("\n")
        .filter((line) => /^(export )?(const|let|var) [^=]*= *new /.test(line));
      expect(topLevelNew).toEqual([]);
    },
  );

  it("mortgage-page builds its formatters on first use, once", async () => {
    vi.resetModules();
    const numberFormat = vi.spyOn(Intl, "NumberFormat");
    const dateFormat = vi.spyOn(Intl, "DateTimeFormat");
    const page = await import("./mortgage-page.js");
    // Modules it imports may build their own at load (joint-share.ts does, as on main); count from
    // here. Built at load, mortgage-page's formatter would add no call on first use; built lazily,
    // exactly one, and none after.
    const numbersAtLoad = numberFormat.mock.calls.length;
    const datesAtLoad = dateFormat.mock.calls.length;
    expect(page.formatRate(4.25)).toBe("4.25%");
    expect(page.formatRate(4.5)).toBe("4.5%");
    expect(numberFormat.mock.calls.length - numbersAtLoad).toBe(1);
    expect(page.formatIsoMonthYear("2045-09-01")).toBe("Sep 2045");
    expect(page.formatIsoMonthYear("2045-01-01")).toBe("Jan 2045");
    expect(dateFormat.mock.calls.length - datesAtLoad).toBe(1);
    vi.restoreAllMocks();
  });
});

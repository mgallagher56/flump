// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] ?? "").replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the mortgage estimates entry", () => {
  it("reaches the page, the loan estimates, the solver and the tax but no vector, sign-off check, take-home what-if, health score or picture builder", () => {
    const files = [...reach(resolve(__dirname, "mortgage-estimates-entry.ts"))];
    for (const name of [
      "/mortgage-estimates-page.ts",
      "/mortgage-affordability.ts",
      "/property-price-solver.ts",
      "/uk-property-transaction-tax.ts",
      "/mortgage-rate-assumptions.ts",
      "/mortgage.ts",
      "/picture/budget-figures.ts",
      "/picture/selectors/housing-room.ts",
    ]) {
      expect(files.some((f) => f.endsWith(name))).toBe(true);
    }
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("is not re-exported from the package root, so it stays out of web's first-load chunk", () => {
    const root = readFileSync(resolve(__dirname, "index.ts"), "utf8");
    expect(root).not.toContain("mortgage-estimates-page");
    expect(root).not.toContain("mortgage-estimates-entry");
  });

  it("exports what the Mortgage estimates screens use", async () => {
    const entry = await import("./mortgage-estimates-entry.js");
    const exported = new Map(Object.entries(entry));
    for (const name of [
      "selectMortgageEstimatesFromRows",
      "selectMortgageEstimatesSaved",
      "mortgageEstimatesHousingRoom",
      "housingRoomShown",
      "estimatesDefaultMonthlyPayment",
      "mortgageEstimatesSavedScenario",
      "estimatesBudgetLoanInput",
      "estimatesIncomeInput",
      "estimatesStampDutyFromTool",
      "estimatesRateChangeLoan",
      "estimatesRateChangeRate",
      "estimatesShowsStampDuty",
      "currentHousingFact",
      "loanFromPaymentView",
      "incomeMultipleView",
      "readIncomeMultiple",
      "incomeMultipleFallback",
      "depositDrawerStartsOpen",
      "rateTableMonthLabel",
      "rateChangeView",
      "rateChangeFixEnd",
      "rateChangeDeltaUnit",
      "formatLongMonthYear",
      "stampDutyView",
      "stampDutyTaxAnswers",
      "estimateStampDuty",
      "formatTax",
      "formatLongDate",
      "taxLabel",
      "estimateSpanText",
      "calculateBudgetLoanEstimate",
      "calculateIncomeMultipleRange",
      "calculatePropertyTransactionTax",
      "solvePropertyPrice",
      "isFigureKnown",
      "roundEstimate",
    ]) {
      expect(typeof exported.get(name)).toBe("function");
    }
    expect(entry.DEFAULT_INCOME_MULTIPLE_LOW).toBe(4);
    expect(entry.DEFAULT_INCOME_MULTIPLE_HIGH).toBe(4.5);
    expect(entry.DEFAULT_ESTIMATE_TERM_MONTHS).toBe(300);
    expect(entry.DEFAULT_RATE_CHANGE_DELTA_PCT).toBe(1);
    expect(typeof entry.MORTGAGE_ESTIMATE_STANDALONE_NOTICE).toBe("string");
  });
});

describe("the page module has no module-level side effects", () => {
  it("builds nothing with new at module level", () => {
    const source = readFileSync(resolve(__dirname, "mortgage-estimates-page.ts"), "utf8");
    const topLevelNew = source
      .split("\n")
      .filter((line) => /^(export )?(const|let|var) [^=]*= *new /.test(line));
    expect(topLevelNew).toEqual([]);
  });

  it("builds its date formatters on first use, once", async () => {
    vi.resetModules();
    const dateFormat = vi.spyOn(Intl, "DateTimeFormat");
    const page = await import("./mortgage-estimates-page.js");
    const atLoad = dateFormat.mock.calls.length;
    expect(page.rateTableMonthLabel()).toBe("November 2026");
    expect(page.rateTableMonthLabel()).toBe("November 2026");
    expect(page.formatLongDate("2025-04-01")).toBe("1 April 2025");
    expect(page.formatLongDate("2026-11-22")).toBe("22 November 2026");
    expect(page.formatLongMonthYear("2028-03-01")).toBe("March 2028");
    expect(page.formatLongMonthYear("2028-09-15")).toBe("September 2028");
    // One each for the rate table month, the long date and the long month.
    expect(dateFormat.mock.calls.length - atLoad).toBe(3);
    vi.restoreAllMocks();
  });
});

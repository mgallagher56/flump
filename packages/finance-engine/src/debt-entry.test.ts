// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as entry from "./debt-entry.js";
import * as payoff from "./debt-payoff.js";
import * as studentLoan from "./debt-payoff-student-loan.js";
import * as root from "./index.js";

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

describe("the debt entry", () => {
  it("reaches the page and the payoff core but no student loan rules, vector or sign-off check", () => {
    const files = [...reach(resolve(__dirname, "debt-entry.ts"))];
    expect(files.some((f) => f.endsWith("/debt-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/debt-payoff.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/debt-payoff-student-loan.ts"))).toBe(false);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("the payoff core reaches no tax rules at all", () => {
    const files = [...reach(resolve(__dirname, "debt-payoff.ts"))];
    expect(files.map((f) => f.slice(f.lastIndexOf("/") + 1))).toEqual(["debt-payoff.ts"]);
  });

  it("the package root still hands out the schedule, the student loan estimates and the same assumed rate", () => {
    expect(root.compareAvalancheAndSnowball).toBe(payoff.compareAvalancheAndSnowball);
    expect(root.calculateDebtSchedule).toBe(payoff.calculateDebtSchedule);
    expect(root.evaluateUkStudentLoan).toBe(studentLoan.evaluateUkStudentLoan);
    expect(root.evaluateUkStudentLoanOrRefusal).toBe(studentLoan.evaluateUkStudentLoanOrRefusal);
    expect(root.studentLoanEstimateNotPublishedNotice).toBe(
      studentLoan.studentLoanEstimateNotPublishedNotice,
    );
    expect(root.calculateDebtToWealthBridge).toBe(studentLoan.calculateDebtToWealthBridge);
    expect(root.bridgePayoffMonth).toBe(studentLoan.bridgePayoffMonth);
    expect(payoff.ASSUMED_PROMO_REVERT_APR_PCT).toBe(24.9);
    expect(entry.ASSUMED_PROMO_REVERT_APR_PCT).toBe(24.9);
  });

  it("exports what the mobile Debt screen uses", () => {
    for (const name of [
      "selectDebtPageFromRows",
      "selectDebtPage",
      "debtPageDebts",
      "debtLeftOver",
      "debtScenarioOutcome",
      "selectPayExtra",
      "formatPayoffDuration",
      "interestInFirstYear",
      "payExtraLeftOver",
      "compareAvalancheAndSnowball",
      "calculateDebtSchedule",
    ]) {
      expect(typeof (entry as Record<string, unknown>)[name]).toBe("function");
    }
  });
});

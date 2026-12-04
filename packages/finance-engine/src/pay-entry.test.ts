// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_RAISE,
  formatFigureWorking,
  getUkTaxYearContext,
  isFigureKnown,
  listWords,
  MISSING_LABELS,
  PAY_RISE_MAX,
  PAY_RISE_STEP,
  selectPayPage,
  selectPayRise,
} from "./pay-entry.js";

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

describe("the pay entry", () => {
  it("reaches the page and the take-home core but no vector, no sign-off check, no what-if and no payoff schedule", () => {
    const files = [...reach(resolve(__dirname, "pay-entry.ts"))];
    expect(files.some((f) => f.endsWith("/pay-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/picture/selectors/take-home.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/uk-take-home-core.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-what-if.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("debt-payoff.ts"))).toBe(false);
  });

  it("exports what the mobile Pay tab uses", () => {
    for (const fn of [
      selectPayPage,
      selectPayRise,
      listWords,
      isFigureKnown,
      formatFigureWorking,
      getUkTaxYearContext,
    ]) {
      expect(typeof fn).toBe("function");
    }
    expect(DEFAULT_RAISE).toBe(5000);
    expect(PAY_RISE_MAX).toBe(20_000);
    expect(PAY_RISE_STEP).toBe(500);
    expect(MISSING_LABELS).toEqual({
      employmentType: "employment type",
      pensionPercent: "pension contribution",
      isSalarySacrifice: "pension method",
    });
  });
});

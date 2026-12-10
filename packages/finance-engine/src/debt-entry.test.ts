// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import * as entry from "./debt-entry.js";
import * as payoff from "./debt-payoff.js";
import * as root from "./index.js";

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

describe("the debt entry", () => {
  // The entry reaches debt-payoff.ts whole, its student loan estimates included, and through them
  // and the budget's left over the UK tax year rules. A split that kept the estimates out cost the
  // marketing site 150 bytes gzipped in its shared Header chunk, by reordering code gzip packs less
  // well (measured against main on 2 December 2026; no code was added), so it was undone
  // (coordinator, 2 December 2026). What stays out: the vector catalogue and its sign-off check.
  it("reaches the page and the payoff schedule but no vector catalogue or sign-off check", () => {
    const files = [...reach(resolve(__dirname, "debt-entry.ts"))];
    expect(files.some((f) => f.endsWith("/debt-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/debt-payoff.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("the package root hands out the entry's schedule and the same assumed rate", () => {
    expect(root.compareAvalancheAndSnowball).toBe(payoff.compareAvalancheAndSnowball);
    expect(root.calculateDebtSchedule).toBe(payoff.calculateDebtSchedule);
    expect(entry.compareAvalancheAndSnowball).toBe(payoff.compareAvalancheAndSnowball);
    expect(payoff.ASSUMED_PROMO_REVERT_APR_PCT).toBe(24.9);
    expect(entry.ASSUMED_PROMO_REVERT_APR_PCT).toBe(24.9);
  });

  it("exports what the mobile Debt screen uses", () => {
    for (const name of [
      "selectDebtPageFromRows",
      "selectDebtPage",
      "debtPageDebts",
      "debtPageOverdrawnAccounts",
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

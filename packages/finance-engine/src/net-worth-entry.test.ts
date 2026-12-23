// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import * as entry from "./net-worth-entry.js";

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

describe("the net worth entry", () => {
  it("reaches no test vector module, so the app bundle carries none", () => {
    const files = [...reach(resolve(__dirname, "net-worth-entry.ts"))];
    expect(files.some((f) => f.endsWith("net-worth-change.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
  });

  it("exports what the mobile Home hero uses", () => {
    for (const name of [
      "joinNetWorthLeftOut",
      "netWorthBasisFromProfile",
      "selectNetWorthChange",
      "selectNetWorthTrend",
      "formatTrendTodayLine",
      "selectNetWorth",
      "PortfolioSnapshot",
      "selectSavedNetWorthSeries",
      "holdPendingMonth",
      // The settings page offers only the choices that change a figure (E12 S9).
      "netWorthChoicesAvailable",
      "offersAnyNetWorthChoice",
      // Net worth history's spreadsheet and over-time sections (E30 v2 on the phone).
      "formatSnapshotHistoryCsv",
      "snapshotCsvFileName",
      "selectHoldingsOverTime",
      "selectDebtsOverTime",
      "selectHoldingsChartGroups",
      "holdingsRestAmount",
      // Recorded against the estimate (E30 v2 V4 on the phone).
      "selectSnapshotForecast",
      "forecastFlatSentence",
      "forecastAddedLaterSentence",
    ]) {
      expect(typeof (entry as Record<string, unknown>)[name]).toBe("function");
    }
  });
});

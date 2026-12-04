// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import * as entry from "./pay-entry.js";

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
    for (const name of [
      "selectPayPage",
      "selectPayRise",
      "listWords",
      "isFigureKnown",
      "formatFigureWorking",
      "getUkTaxYearContext",
    ]) {
      expect(typeof (entry as Record<string, unknown>)[name]).toBe("function");
    }
    expect(entry.DEFAULT_RAISE).toBe(5000);
    expect(entry.PAY_RISE_MAX).toBe(20_000);
    expect(entry.PAY_RISE_STEP).toBe(500);
    expect(entry.MISSING_LABELS).toEqual({
      employmentType: "employment type",
      pensionPercent: "pension contribution",
      isSalarySacrifice: "pension method",
    });
  });
});

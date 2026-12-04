// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  availableTaxYears,
  getCurrentUKTaxYear,
  getUkTaxYearContext,
  isRecordActiveInTaxYear,
  mtdIncomeTaxPosition,
  ratesContextForYear,
  rentalShareLines,
  rentalShareNotice,
  resolveSelectedTaxYear,
  SELF_ASSESSMENT_SOURCE_ORDER,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
  selfAssessmentPaymentDates,
  TAPER_NOTE_END,
  TAPER_NOTE_FROM,
  TAPER_NOTE_START,
  taxYearFromParam,
  taxYearToParam,
} from "./self-assessment-entry.js";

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

describe("the self assessment entry", () => {
  it("reaches the page and the core tax calculator but no vector, no sign-off check, no take-home, no what-if and no payoff schedule", () => {
    const files = [...reach(resolve(__dirname, "self-assessment-entry.ts"))];
    expect(files.some((f) => f.endsWith("/self-assessment-page.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/tax-calculator.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/tax-estimate-inputs.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-what-if.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("debt-payoff.ts"))).toBe(false);
  });

  it("exports what the mobile Self Assessment pages use", () => {
    for (const fn of [
      selectSelfAssessmentPage,
      selectSelfAssessmentSource,
      availableTaxYears,
      resolveSelectedTaxYear,
      taxYearToParam,
      taxYearFromParam,
      rentalShareNotice,
      rentalShareLines,
      selfAssessmentPaymentDates,
      isRecordActiveInTaxYear,
      getCurrentUKTaxYear,
      getUkTaxYearContext,
      ratesContextForYear,
      mtdIncomeTaxPosition,
    ]) {
      expect(typeof fn).toBe("function");
    }
    expect(SELF_ASSESSMENT_SOURCE_ORDER).toEqual(["self-employed", "rental", "savings", "paye"]);
    expect([TAPER_NOTE_FROM, TAPER_NOTE_START, TAPER_NOTE_END]).toEqual([90_000, 100_000, 125_140]);
  });
});

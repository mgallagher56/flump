// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  availableTaxYears,
  btlPropertyYields,
  bulkTaxRecordRequests,
  calculatedInterestOffers,
  copyTaxYearCandidates,
  copyTaxYearRequest,
  getCategoriesForSource,
  getCurrentUKTaxYear,
  getTaxYearForRecordDate,
  getUkCalendarDate,
  getUkTaxYearContext,
  isRecordActiveInTaxYear,
  linkableAccountsFor,
  MTD_INCOME_TAX_GOV_UK_LINKS,
  mtdIncomeTaxPosition,
  rateDatesOnlyMortgages,
  ratePeriodsFromDrafts,
  ratesContextForYear,
  rentalShareLines,
  rentalShareNotice,
  rentalSharesFromAccounts,
  rentForPropertyInYear,
  resolveSelectedTaxYear,
  SELF_ASSESSMENT_SOURCE_ORDER,
  selectBtlPropertyYields,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
  selectTaxPot,
  selfAssessmentPaymentPlans,
  SUPPORTED_UK_TAX_YEARS,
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
    expect(files.some((f) => f.endsWith("/btl-yield.ts"))).toBe(true);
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
      selectTaxPot,
      availableTaxYears,
      resolveSelectedTaxYear,
      taxYearToParam,
      taxYearFromParam,
      rentalShareNotice,
      rentalShareLines,
      selfAssessmentPaymentPlans,
      // Figures to check, linking and copying a year, as the website has them.
      calculatedInterestOffers,
      rateDatesOnlyMortgages,
      linkableAccountsFor,
      ratePeriodsFromDrafts,
      copyTaxYearCandidates,
      copyTaxYearRequest,
      bulkTaxRecordRequests,
      isRecordActiveInTaxYear,
      getCurrentUKTaxYear,
      getUkTaxYearContext,
      ratesContextForYear,
      mtdIncomeTaxPosition,
      rentalSharesFromAccounts,
      getCategoriesForSource,
      getTaxYearForRecordDate,
      getUkCalendarDate,
      // The Mortgage screen's buy to let yields (E12 S22 PR D).
      selectBtlPropertyYields,
      btlPropertyYields,
      rentForPropertyInYear,
    ]) {
      expect(typeof fn).toBe("function");
    }
    // The Making Tax Digital notice's GOV.UK links and the record dialog's date range (web's).
    expect(MTD_INCOME_TAX_GOV_UK_LINKS.check).toMatch(/^https:\/\/www\.gov\.uk\//);
    expect([SUPPORTED_UK_TAX_YEARS[0], SUPPORTED_UK_TAX_YEARS.at(-1)]).toEqual([
      "2020/21",
      "2027/28",
    ]);
    expect(SELF_ASSESSMENT_SOURCE_ORDER).toEqual(["self-employed", "rental", "savings", "paye"]);
    expect([TAPER_NOTE_FROM, TAPER_NOTE_START, TAPER_NOTE_END]).toEqual([90_000, 100_000, 125_140]);
  });
});

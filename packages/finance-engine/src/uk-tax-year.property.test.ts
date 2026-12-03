/**
 * E4 T14 (F-06): table-value, sweep (property) and boundary tests per supported tax year.
 *
 * Tax figures policy: every expected value below is read from GOV.UK (source
 * URL in each comment) or hand-derived from such values. Anything that could
 * not be confirmed is marked "UNVERIFIED: <reason>" next to the figure; those
 * figures pin the value the engine already used and must not be treated as
 * signed off.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { calculateMonthlyMortgagePayment } from "./mortgage.js";
import { getCurrentUKTaxYear } from "./tax-rules.js";
import { SUPPORTED_UK_TAX_YEARS } from "./types.js";
import type { UkTaxRegion, UkTaxYear } from "./types.js";
import {
  calculateEmployeeNi,
  getCurrentUkTaxYear,
  getUkTaxYearRules,
  UnsupportedUkTaxYearError,
} from "./uk-tax-year.js";
import { calculateTaxTrapRelief, calculateUkTax } from "./uk-tax.js";

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
// Table values per year
// ---------------------------------------------------------------------------

interface YearVector {
  /** Personal allowance. */
  pa: number;
  /** Basic rate band width (taxable income). */
  basicBand: number;
  /** Taxable-income threshold where the additional rate starts. */
  additionalThreshold: number;
  /** Class 1 primary threshold, upper earnings limit, main and upper rates. */
  ni: { pt: number; uel: number; main: number; upper: number };
  /** Student loan thresholds; undefined = plan not listed for that year. */
  studentLoan: {
    plan1?: number;
    plan2: number;
    plan4?: number;
    plan5?: number;
    postgrad: number;
  };
  /** UNVERIFIED notes for figures in this row. */
  unverified: Array<string>;
}

/**
 * Sources (all GOV.UK):
 * - Income tax 2023/24 to 2026/27:
 *   https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past
 * - Income tax 2020/21 to 2022/23: UK Government Web Archive captures of https://www.gov.uk/income-tax-rates
 *   (20200901000000, 20211001000000, 20220801195953).
 * - NI and student loans: https://www.gov.uk/guidance/rates-and-thresholds-for-employers-YYYY-to-YYYY
 *   (https://www.gov.uk/guidance/rates-and-thresholds-for-employers-YYYY-to-YYYY), student loan table and employee NI table of each year's page.
 * Basic band widths are derived by subtraction: upper limit of the basic band minus the
 * personal allowance (2020/21: 50,000 - 12,500 = 37,500; 2021/22 on: 50,270 - 12,570 = 37,700).
 */
const YEAR_VECTORS: Record<UkTaxYear, YearVector> = {
  "2020/21": {
    // https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2020-to-2021
    pa: 12_500,
    basicBand: 37_500,
    additionalThreshold: 150_000,
    ni: { pt: 9500, uel: 50_000, main: 0.12, upper: 0.02 },
    studentLoan: { plan1: 19_390, plan2: 26_575, postgrad: 21_000 }, // Plan 4 not on the page (UNVERIFIED, omitted)
    unverified: ["Plan 4 is not listed on the 2020 to 2021 employer page"],
  },
  "2021/22": {
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 150_000,
    ni: { pt: 9568, uel: 50_270, main: 0.12, upper: 0.02 },
    studentLoan: { plan1: 19_895, plan2: 27_295, plan4: 25_000, postgrad: 21_000 },
    unverified: [],
  },
  "2022/23": {
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 150_000,
    // UNVERIFIED: full-year approximation of a mid-year change. 11,908 and 12.73% / 2.73% are the
    // annual-method figures GOV.UK prints for directors, applied to all employees.
    ni: { pt: 11_908, uel: 50_270, main: 0.1273, upper: 0.0273 },
    studentLoan: { plan1: 20_195, plan2: 27_295, plan4: 25_375, postgrad: 21_000 },
    unverified: ["Class 1 NI is an annual approximation of mid-year changes"],
  },
  "2023/24": {
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 125_140,
    // UNVERIFIED: 11.5% = (9 x 12% + 3 x 10%) / 12 is derived arithmetic, not a printed figure.
    ni: { pt: 12_570, uel: 50_270, main: 0.115, upper: 0.02 },
    // UNVERIFIED: Plan 5 25,000 is not on the 2023 to 2024 page.
    studentLoan: { plan1: 22_015, plan2: 27_295, plan4: 27_660, plan5: 25_000, postgrad: 21_000 },
    unverified: ["Class 1 main rate is derived", "Plan 5 not on the page"],
  },
  "2024/25": {
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 125_140,
    ni: { pt: 12_570, uel: 50_270, main: 0.08, upper: 0.02 },
    // UNVERIFIED: Plan 5 25,000 is not on the 2024 to 2025 page.
    studentLoan: { plan1: 24_990, plan2: 27_295, plan4: 31_395, plan5: 25_000, postgrad: 21_000 },
    unverified: ["Plan 5 not on the page"],
  },
  "2025/26": {
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 125_140,
    ni: { pt: 12_570, uel: 50_270, main: 0.08, upper: 0.02 },
    // UNVERIFIED: Plan 5 25,000 is not on the 2025 to 2026 page.
    studentLoan: { plan1: 26_065, plan2: 28_470, plan4: 32_745, plan5: 25_000, postgrad: 21_000 },
    unverified: ["Plan 5 not on the page"],
  },
  "2026/27": {
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 125_140,
    ni: { pt: 12_570, uel: 50_270, main: 0.08, upper: 0.02 },
    studentLoan: { plan1: 26_900, plan2: 29_385, plan4: 33_795, plan5: 25_000, postgrad: 21_000 },
    unverified: [],
  },
  "2027/28": {
    // Provisional year. PA 12,570 and basic band 37,700 (50,270 - 12,570) are enacted:
    // https://www.legislation.gov.uk/ukpga/2026/11/section/10/enacted
    // Additional-rate threshold 125,140 (100,000 + 2 x 12,570, where the taper removes the PA),
    // Class 1 PT 12,570, UEL 50,270, 8% / 2%: announced, not yet law, Budget 2026 OOTLAR Annex A
    // https://www.gov.uk/government/publications/budget-2026-overview-of-tax-legislation-and-rates-ootlar/annex-a-rates-and-allowances
    pa: 12_570,
    basicBand: 37_700,
    additionalThreshold: 125_140,
    ni: { pt: 12_570, uel: 50_270, main: 0.08, upper: 0.02 },
    // Announced: https://www.gov.uk/government/news/student-loans-repayment-threshold-announcement
    // Plan 2 29,385, Plan 5 26,025, postgraduate 21,000. Plan 1 and Plan 4 are not published (omitted).
    studentLoan: { plan2: 29_385, plan5: 26_025, postgrad: 21_000 },
    unverified: [],
  },
};

describe("table values per supported tax year", () => {
  it("covers exactly the supported years", () => {
    expect(Object.keys(YEAR_VECTORS)).toEqual([...SUPPORTED_UK_TAX_YEARS]);
  });

  it.each(SUPPORTED_UK_TAX_YEARS)("%s income tax table equals the vector", (year) => {
    const v = YEAR_VECTORS[year];
    const { ewni } = getUkTaxYearRules(year);
    expect(ewni.personalAllowance).toBe(v.pa);
    expect(ewni.basicRateBandWidth).toBe(v.basicBand);
    expect(ewni.higherRateThreshold).toBe(v.pa + v.basicBand);
    expect(ewni.additionalRateThreshold).toBe(v.additionalThreshold);
    expect(ewni.basicRate).toBe(0.2);
    expect(ewni.higherRate).toBe(0.4);
    expect(ewni.additionalRate).toBe(0.45);
    expect(ewni.personalAllowanceTaperStart).toBe(100_000);
  });

  it.each(SUPPORTED_UK_TAX_YEARS)("%s Class 1 NI table equals the vector", (year) => {
    const v = YEAR_VECTORS[year].ni;
    const { class1 } = getUkTaxYearRules(year).ni;
    expect(class1.primaryThreshold).toBe(v.pt);
    expect(class1.upperEarningsLimit).toBe(v.uel);
    expect(class1.mainRate).toBe(v.main);
    expect(class1.upperRate).toBe(v.upper);
  });

  it.each(SUPPORTED_UK_TAX_YEARS)("%s student loan thresholds equal the vector", (year) => {
    const v = YEAR_VECTORS[year].studentLoan;
    const plans = getUkTaxYearRules(year).studentLoans.plans;
    if (year === "2027/28") {
      // No Plan 1 or Plan 4 threshold is published for 2027/28, so the engine lists neither
      // (and refuses them); only Plan 2, Plan 5 and postgraduate are compared for that year.
      expect(plans.plan1).toBeUndefined();
      expect(plans.plan4).toBeUndefined();
    } else {
      expect(plans.plan1?.threshold).toBe(v.plan1);
      expect(plans.plan4?.threshold).toBe(v.plan4);
    }
    expect(plans.plan2.threshold).toBe(v.plan2);
    expect(plans.plan5?.threshold).toBe(v.plan5);
    expect(plans.postgrad.threshold).toBe(v.postgrad);
    for (const plan of [plans.plan1, plans.plan2, plans.plan4, plans.plan5]) {
      if (plan) {
        expect(plan.rate).toBe(0.09);
      }
    }
    expect(plans.postgrad.rate).toBe(0.06);
  });

  it.each(SUPPORTED_UK_TAX_YEARS)(
    "%s: figures marked UNVERIFIED here are flagged by the rules",
    (year) => {
      const v = YEAR_VECTORS[year];
      const rules = getUkTaxYearRules(year);
      if (v.unverified.length > 0) {
        expect(rules.verified, year).toBe(false);
        expect(
          rules.unverified.some((n) => n.startsWith("UNVERIFIED:")),
          year,
        ).toBe(true);
      }
    },
  );
});

// ---------------------------------------------------------------------------
// Deterministic sweep 0..300000 step 250
// ---------------------------------------------------------------------------

const REGIONS: Array<UkTaxRegion> = ["ENGLAND_NI_WALES", "SCOTLAND"];
const GROSSES: Array<number> = [];
for (let g = 0; g <= 300_000; g += 250) {
  GROSSES.push(g);
}

interface SweepVariant {
  name: string;
  pensionPct: number;
  plan: "NONE" | "PLAN_1" | "PLAN_2";
  sacrifice?: boolean;
}

// Non-salary-sacrifice pension keeps net + deductions + pension = gross checkable.
const VARIANTS: Array<SweepVariant> = [
  { name: "no pension, no loan", pensionPct: 0, plan: "NONE" },
  { name: "5% pension, plan 2 loan", pensionPct: 5, plan: "PLAN_2" },
  // E23 D10: the sacrificed salary must leave take-home too (it used to stay in net pay).
  { name: "8% salary sacrifice, plan 1 loan", pensionPct: 8, plan: "PLAN_1", sacrifice: true },
];

/**
 * The combinations the engine deliberately refuses for 2027/28 (owner decision): no Scottish
 * table and no Plan 1 or Plan 4 threshold is published for that year, so they throw
 * UnsupportedUkTaxYearError. The sweep leaves out only these; the first test below checks they
 * throw, so the exclusion cannot hide a different failure.
 */
function isRefusedCase(year: UkTaxYear, region: UkTaxRegion, plan = "NONE"): boolean {
  if (year !== "2027/28") {
    return false;
  }
  return region === "SCOTLAND" || plan === "PLAN_1" || plan === "PLAN_4";
}

describe("sweep 0..300000 step 250 per year, region and variant", () => {
  const cases = SUPPORTED_UK_TAX_YEARS.flatMap((year) =>
    REGIONS.flatMap((region) => VARIANTS.map((variant) => ({ year, region, variant }))),
  ).filter(({ year, region, variant }) => !isRefusedCase(year, region, variant.plan));

  it("the refused 2027/28 combinations throw UnsupportedUkTaxYearError", () => {
    const y = "2027/28" as const;
    expect(() => calculateUkTax({ grossSalary: 40_000, taxYear: y, region: "SCOTLAND" })).toThrow(
      UnsupportedUkTaxYearError,
    );
    for (const studentLoanPlan of ["PLAN_1", "PLAN_4"] as const) {
      expect(() => calculateUkTax({ grossSalary: 40_000, taxYear: y, studentLoanPlan })).toThrow(
        UnsupportedUkTaxYearError,
      );
    }
  });

  it.each(cases)("$year $region ($variant.name)", ({ year, region, variant }) => {
    let prevNet = Number.NEGATIVE_INFINITY;
    let prevGross = 0;
    const violations: Array<string> = [];
    for (const gross of GROSSES) {
      const r = calculateUkTax({
        grossSalary: gross,
        taxYear: year,
        region,
        pensionContributionPct: variant.pensionPct,
        isSalarySacrifice: variant.sacrifice ?? false,
        studentLoanPlan: variant.plan,
      });
      const pension = r.employeePensionDeductionGbp;
      if (r.incomeTaxGbp < 0) {
        violations.push(`tax<0 at ${gross}: ${r.incomeTaxGbp}`);
      }
      if (r.nationalInsuranceGbp < 0) {
        violations.push(`NI<0 at ${gross}`);
      }
      if (r.studentLoanDeductionGbp < 0) {
        violations.push(`SL<0 at ${gross}`);
      }
      if (r.netTakeHomePayAnnualGbp < prevNet - 1e-9) {
        violations.push(
          `net fell between ${prevGross} (${prevNet}) and ${gross} (${r.netTakeHomePayAnnualGbp})`,
        );
      }
      const sum =
        r.netTakeHomePayAnnualGbp +
        r.incomeTaxGbp +
        r.nationalInsuranceGbp +
        r.studentLoanDeductionGbp +
        pension;
      if (Math.abs(sum - gross) > 0.01) {
        violations.push(`identity at ${gross}: components sum to ${sum}`);
      }
      prevNet = r.netTakeHomePayAnnualGbp;
      prevGross = gross;
    }
    expect(violations.slice(0, 5)).toEqual([]);
  });

  // The sweep's time is reported, not asserted: a fixed limit in milliseconds tests the CI machine's
  // load, not the code (E41; the backend specs now run beside this package). What is asserted is
  // that every year, region and salary in the sweep returns a result.
  // The 20 s limit covers CI machine load under coverage (128 ms locally), not the code.
  it("the whole sweep returns a result for every year, region and salary, and reports its time", async ({
    annotate,
  }) => {
    const t0 = performance.now();
    let results = 0;
    let expected = 0;
    for (const year of SUPPORTED_UK_TAX_YEARS) {
      for (const region of REGIONS) {
        if (isRefusedCase(year, region)) {
          continue;
        }
        expected += GROSSES.length;
        for (const gross of GROSSES) {
          const r = calculateUkTax({ grossSalary: gross, taxYear: year, region });
          if (Number.isFinite(r.netTakeHomePayAnnualGbp)) {
            results++;
          }
        }
      }
    }
    const ms = performance.now() - t0;
    // Every year and region pair except Scotland in 2027/28 (refused, see isRefusedCase).
    expect(expected).toBe((SUPPORTED_UK_TAX_YEARS.length * REGIONS.length - 1) * GROSSES.length);
    expect(results).toBe(expected);
    await annotate(`${results} calculations in ${ms.toFixed(0)} ms`);
  }, 20_000);

  // calculateUkTax reads Class 1 NI from the per-year table (previously year-less; fixed in E4).
  it("calculateUkTax NI equals the per-year Class 1 NI for every supported year", () => {
    for (const year of SUPPORTED_UK_TAX_YEARS) {
      const rules = getUkTaxYearRules(year);
      for (const gross of [20_000, 60_000, 120_000]) {
        const r = calculateUkTax({ grossSalary: gross, taxYear: year });
        expect(r.nationalInsuranceGbp, `${year} ${gross}`).toBeCloseTo(
          calculateEmployeeNi(gross, rules),
          2,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Mortgage payment: exact value
// ---------------------------------------------------------------------------

describe("mortgage payment exact value", () => {
  it("250,000 at 4.5% over 25 years (300 months) is 1,389.58", () => {
    // M = P r (1+r)^n / ((1+r)^n - 1), r = 0.045 / 12 = 0.00375, n = 300.
    // (1.00375)^300 = 3.073742528...; M = 250000 x 0.00375 x 3.073742528 / 2.073742528
    //   = 937.5 x 1.482197... = 1389.5811949... -> 1389.58 to the penny.
    expect(calculateMonthlyMortgagePayment(250_000, 4.5, 300)).toBe(1389.58);
    const r = 0.045 / 12;
    const f = (1 + r) ** 300;
    expect(f).toBeCloseTo(3.073742528, 9);
    expect(250_000 * ((r * f) / (f - 1))).toBeCloseTo(1389.5811949, 6);
  });
});

// ---------------------------------------------------------------------------
// 5 / 6 April boundary with fake timers (UK calendar date, Europe/London)
// ---------------------------------------------------------------------------

describe("tax year rollover at 5/6 April with fake timers", () => {
  it.each([
    // BST starts last Sunday of March, so London = UTC + 1 on these dates.
    ["2025-04-05T22:59:59Z", "2024/25"], // 23:59:59 on 5 April 2025
    ["2025-04-05T23:00:00Z", "2025/26"], // 00:00:00 on 6 April 2025
    ["2026-04-05T22:59:59Z", "2025/26"],
    ["2026-04-05T23:00:00Z", "2026/27"],
  ] as const)("at %s the current year is %s", (instant, expected) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(instant));
    expect(getCurrentUkTaxYear()).toBe(expected);
    expect(getCurrentUKTaxYear()).toBe(expected);
    expect(calculateUkTax({ grossSalary: 50_000 }).taxYear).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// Unknown years throw
// ---------------------------------------------------------------------------

describe("unknown tax years", () => {
  it("getUkTaxYearRules throws UnsupportedUkTaxYearError instead of falling back", () => {
    expect(() => getUkTaxYearRules("1999/00" as UkTaxYear)).toThrow(UnsupportedUkTaxYearError);
    expect(() => getUkTaxYearRules("2028/29" as UkTaxYear)).toThrow(UnsupportedUkTaxYearError);
    for (const year of SUPPORTED_UK_TAX_YEARS) {
      expect(getUkTaxYearRules(year).ewni.personalAllowance).toBe(YEAR_VECTORS[year].pa);
    }
  });
});

// ---------------------------------------------------------------------------
// D7-a: tax trap rates
// ---------------------------------------------------------------------------

describe("tax trap rates (D7-a)", () => {
  // EWNI at 110,000: income tax 40% + 20% (taper: 1 per 2, taxed at 40%) = 60% (income tax only);
  // plus 2% NI above the upper earnings limit = 62%.
  // Scotland at 110,000: advanced rate 45% (taxable income 110,000 - 7,570 = 102,430, inside the
  // 62,430 to 125,140 band in 2024/25 to 2026/27) + 22.5% taper = 67.5%; + 2% NI = 69.5%.
  // Sources: https://www.gov.uk/income-tax-rates/income-over-100000 (taper),
  // https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2025-to-2026 (Scottish bands, UEL, NI rates).
  it("EWNI 110000: income tax rate 60, effective incl NI 62, saved 6000 / 6200", () => {
    const t = calculateTaxTrapRelief(110_000);
    expect(t.marginalRatePct).toBe(60);
    expect(t.effectiveMarginalRatePct).toBe(62);
    expect(t.estimatedTaxSavedByEscapingGbp).toBe(6000);
    expect(t.estimatedTaxSaved).toBe(6200);
  });

  it("Scotland 110000: income tax rate 67.5, effective incl NI 69.5, saved 6750 / 6950", () => {
    const t = calculateTaxTrapRelief(110_000, "2025/26", "SCOTLAND");
    expect(t.marginalRatePct).toBe(67.5);
    expect(t.effectiveMarginalRatePct).toBe(69.5);
    expect(t.estimatedTaxSavedByEscapingGbp).toBe(6750);
    expect(t.estimatedTaxSaved).toBe(6950);
  });

  it("calculateTaxTrapRelief matches analyzeTaxTrap rates and does not overwrite them", () => {
    for (const region of REGIONS) {
      for (const income of [90_000, 100_000, 100_001, 110_000, 125_140, 125_141, 200_000]) {
        const t = calculateTaxTrapRelief(income, "2025/26", region);
        const r = calculateUkTax({ grossSalary: income, taxYear: "2025/26", region });
        expect(t.marginalRatePct, `${region} ${income}`).toBe(r.taxTrap.marginalRatePct);
        expect(t.effectiveMarginalRatePct, `${region} ${income}`).toBe(
          r.taxTrap.effectiveMarginalRatePct,
        );
      }
    }
  });
});

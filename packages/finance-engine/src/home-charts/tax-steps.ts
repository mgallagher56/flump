import { isFigureKnown } from "../picture/figure.js";
import { selectTakeHome, takeHomeTaxInputs } from "../picture/selectors/take-home.js";
import type { UkTaxYear } from "../types.js";
import { getUkTaxYearForDate, isSupportedUkTaxYear } from "../uk-tax-year-calendar.js";
import {
  calculatePersonalAllowanceForYear,
  getUkTaxYearRules,
  incomeTaxBandLimits,
  reliefAtSourceGross,
} from "../uk-tax-year.js";
import { calculateUkTax } from "../uk-tax.js";
import { emptyChart, roundPennies } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartResult,
} from "./types.js";

export interface TaxStep {
  /** The rate as a fraction: 0.2 is 20%. */
  rate: number;
  /** The income it starts and ends at, before the Personal Allowance. Null: no end. */
  from: number;
  to: number | null;
  /** The person's income inside it, and the tax on that. */
  income: number;
  tax: number;
}

export interface TaxStepsFigures extends HomeChartResult<"taxSteps"> {
  taxYear: UkTaxYear;
  /** The person's income for tax: their pay less a pension payment taken before tax. */
  income: number;
  tax: number;
  /** The Personal Allowance first, then each band, up to the one after the income's own. */
  steps: Array<TaxStep>;
  /** The step the top of the income is in. */
  reached: TaxStep;
  /** Where the scale of income ends. */
  axisEnd: number;
  highestRate: number;
  scottish: boolean;
  assumptions: ReadonlyArray<string>;
}

const PAST_THE_BAND = 1.2;

const yearBefore = (taxYear: string): string => {
  const start = Number(taxYear.slice(0, 4)) - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
};

/**
 * Income Tax on pay as steps: each band's rate across the income it covers, with the person's own
 * income filled in. It uses the region's own bands and the pay saved now, so last year's rates are
 * put on today's pay. Rental, savings and dividend income are not in it.
 */
export function selectTaxSteps(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): TaxStepsFigures | HomeChartEmpty {
  const thisYear = getUkTaxYearForDate(data.today);
  const taxYear = choice.source === "lastYear" ? yearBefore(thisYear) : thisYear;
  const { annualSalary, pensionPercent } = data.facts;
  if (!isSupportedUkTaxYear(taxYear) || !annualSalary || pensionPercent === null) {
    return emptyChart("pay");
  }
  const takeHome = selectTakeHome(data.facts, { taxYear });
  const inputs = takeHomeTaxInputs(data.facts, pensionPercent, taxYear);
  if (!isFigureKnown(takeHome) || takeHome.value.basis !== "worked-out" || inputs.refusal) {
    return emptyChart("pay");
  }
  const { region } = inputs.input;
  const rules = getUkTaxYearRules(taxYear);
  const result = calculateUkTax({ ...inputs.input, grossSalary: annualSalary });
  const atSource = inputs.input.pensionMethod === "relief-at-source";
  const allowance = calculatePersonalAllowanceForYear(result.adjustedNetIncomeGbp, rules);
  const taxable = result.taxableIncomeGbp;
  const income =
    taxable > 0
      ? taxable + allowance
      : annualSalary - (atSource ? 0 : result.employeePensionDeductionGbp);
  const extension = atSource ? reliefAtSourceGross(result.employeePensionDeductionGbp, taxYear) : 0;
  const bands = incomeTaxBandLimits(rules, region, extension).map(
    ({ rate, lower, upper }): TaxStep => {
      const inBand = Math.max(0, Math.min(taxable, upper) - lower);
      return {
        rate,
        from: roundPennies(allowance + lower),
        to: Number.isFinite(upper) ? roundPennies(allowance + upper) : null,
        income: roundPennies(inBand),
        tax: roundPennies(inBand * rate),
      };
    },
  );
  const free: TaxStep = {
    rate: 0,
    from: 0,
    to: allowance,
    income: roundPennies(Math.min(income, allowance)),
    tax: 0,
  };
  const all = allowance > 0 ? [free, ...bands] : bands;
  const at = all.map((step) => step.income > 0).lastIndexOf(true);
  const reached = all[at];
  if (!reached) {
    return emptyChart("pay");
  }
  const steps = all.slice(0, at + 2);
  return {
    kind: "taxSteps",
    parts: [],
    taxYear,
    income: roundPennies(income),
    tax: takeHome.value.incomeTax,
    steps,
    reached,
    axisEnd: Math.max(income, reached.to ?? income) * PAST_THE_BAND,
    highestRate: Math.max(...steps.map(({ rate }) => rate)),
    scottish: region === "SCOTLAND",
    assumptions: takeHome.assumptions ?? [],
  };
}

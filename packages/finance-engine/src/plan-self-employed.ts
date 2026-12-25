import { addBudgetMonths } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import type { PayPage } from "./pay-page.js";
import { ASSUMED_REGION_NOTE } from "./picture/selectors/take-home.js";
import type { PlanChange } from "./plan-change.js";
import { isPositive, isZeroOrMore, spendingLine } from "./plan-draft-parts.js";
import type { PickedLine } from "./plan-draft-parts.js";
import type { UkTaxRegion, UkTaxYear } from "./types.js";
import { calculateSelfAssessmentPayments } from "./uk-self-assessment.js";
import {
  calculateClass1AtMainRate,
  calculateClass4AnnualMaximum,
  calculateClass4Ni,
  calculateIncomeTaxOnNonSavingsIncome,
  getUkTaxYearRules,
  isProvisionalUkTaxYear,
  roundPence,
  scottishRatesRefusal,
} from "./uk-tax-year.js";
import type { UkTaxYearRules } from "./uk-tax-year.js";

export const PROFIT_MONTHS = [
  "profitMonth1",
  "profitMonth2",
  "profitMonth3",
  "profitMonth4",
  "profitMonth5",
  "profitMonth6",
  "profitMonth7",
  "profitMonth8",
  "profitMonth9",
  "profitMonth10",
  "profitMonth11",
  "profitMonth12",
] as const;
export type ProfitMonth = (typeof PROFIT_MONTHS)[number];

export interface SelfEmployedDraft {
  starter: "selfEmployed";
  month: BudgetMonth | null;
  lines: ReadonlyArray<PickedLine>;
  /** Null until the person picks: neither way is chosen for them. */
  by: "same" | "months" | null;
  /** What is left after costs each month, when every month is the same. */
  profit: number | null;
  /** The same for each of the first 12 months. An empty one counts as nothing. */
  firstMonths: Readonly<Partial<Record<ProfitMonth, number | null>>>;
  profitAfter: number | null;
  /** Pay before tax from a job in the tax year the work starts in, and in a later one. */
  jobFirst: number | null;
  jobLater: number | null;
  /** The tax already taken from `jobFirst`, or null to work it out. */
  taxTaken: number | null;
  /** The year whose rates every sum uses, and where the person pays tax, from the saved pay. */
  rates: { taxYear: UkTaxYear; region: UkTaxRegion; isRegionAssumed: boolean } | null;
}

export type SelfEmployedField =
  | ProfitMonth
  | "from"
  | "profitBy"
  | "profit"
  | "profitMonths"
  | "profitAfter"
  | "jobFirst"
  | "jobLater"
  | "taxTaken"
  | "taxRates";

export interface SelfEmployedWords {
  newWork: string;
  selfAssessmentTax: string;
}

export interface TaxPayment {
  month: BudgetMonth;
  amount: number;
}

export interface SelfEmployedYear {
  /** "2026/27". */
  taxYear: string;
  /** The months worked in it. */
  months: number;
  profit: number;
  jobPay: number;
  /** On the job pay and the profit together. */
  incomeTax: number;
  /** Class 4 on the profit. */
  nationalInsurance: number;
  /** Tax taken from the job pay: typed, or worked out on that pay alone. */
  takenFromPay: number;
  tax: number;
  /** `tax` spread over `months`. */
  setAside: number;
}

export interface SelfEmployedEstimate {
  years: Array<SelfEmployedYear>;
  payments: Array<TaxPayment>;
  firstAfter: TaxPayment | null;
  /** More already paid towards a bill than it came to, and the month that shows. */
  overpaid: TaxPayment | null;
}

type Rates = NonNullable<SelfEmployedDraft["rates"]>;

/** Null outside the UK, where this form is not offered. */
export function selfEmployedRates(page: PayPage | null): SelfEmployedDraft["rates"] {
  if (!page?.worksOutPay) {
    return null;
  }
  const { taxRegion } = page.facts;
  return {
    taxYear: page.taxYear,
    region: taxRegion === "SCOTLAND" ? "SCOTLAND" : "ENGLAND_NI_WALES",
    isRegionAssumed: taxRegion === null,
  };
}

export const hasSelfEmployedRates = (draft: SelfEmployedDraft): boolean =>
  draft.rates !== null && selfEmployedRefusal(draft) === null;

/** The line to show in place of every figure when this region's rates are not published. */
export const selfEmployedRefusal = ({ rates }: SelfEmployedDraft): string | null =>
  rates === null
    ? null
    : (scottishRatesRefusal(getUkTaxYearRules(rates.taxYear), rates.region)?.notice ?? null);

export interface SelfEmployedNotes {
  taxYear: string;
  /** True when that year's rates are announced and not yet law. */
  announced: boolean;
  /** The region taken as read, in the engine's own words, or null when one is saved. */
  region: string | null;
  /** The bill from which HMRC asks for payments on account. */
  onAccountFrom: number;
}

/** What to say about the rates behind the figures. */
export const selfEmployedNotes = ({ rates }: SelfEmployedDraft): SelfEmployedNotes | null =>
  rates === null
    ? null
    : {
        taxYear: rates.taxYear,
        announced: isProvisionalUkTaxYear(rates.taxYear),
        region: rates.isRegionAssumed ? ASSUMED_REGION_NOTE : null,
        onAccountFrom: getUkTaxYearRules(rates.taxYear).selfAssessment.paymentsOnAccountThreshold,
      };

const taxYearStart = (month: BudgetMonth): number => {
  const [year = "", monthOfYear = ""] = month.split("-");
  return Number(monthOfYear) >= 4 ? Number(year) : Number(year) - 1;
};

/** The form with a new first month. Job pay typed for one tax year is not carried to another. */
export const withWorkMonth = (
  draft: SelfEmployedDraft,
  month: BudgetMonth | null,
): SelfEmployedDraft =>
  draft.month === null || (month !== null && taxYearStart(month) === taxYearStart(draft.month))
    ? { ...draft, month }
    : { ...draft, month, jobFirst: null, taxTaken: null };

/** The first months that have a field of their own: 12, or fewer where the plan ends sooner. */
export const profitMonths = (
  start: BudgetMonth,
  last: BudgetMonth,
): Array<{ field: ProfitMonth; month: BudgetMonth }> =>
  PROFIT_MONTHS.flatMap((field, i) => {
    const month = addBudgetMonths(start, i);
    return month <= last ? [{ field, month }] : [];
  });

export const asksLaterJobPay = ({ month }: SelfEmployedDraft, last: BudgetMonth): boolean =>
  month !== null && taxYearStart(last) > taxYearStart(month);

function profitIn(draft: SelfEmployedDraft, start: BudgetMonth, last: BudgetMonth) {
  if (draft.by === "same") {
    return () => draft.profit ?? 0;
  }
  const typed = new Map(
    profitMonths(start, last).map(({ field, month }) => [month, draft.firstMonths[field] ?? 0]),
  );
  return (month: BudgetMonth): number => typed.get(month) ?? draft.profitAfter ?? 0;
}

function yearOf(
  label: number,
  {
    profit,
    months,
    jobPay,
    taxTaken,
  }: Record<"profit" | "months" | "jobPay", number> & {
    taxTaken: number | null;
  },
  rules: UkTaxYearRules,
  region: UkTaxRegion,
): SelfEmployedYear {
  const incomeTaxOn = (income: number) =>
    calculateIncomeTaxOnNonSavingsIncome(income, rules, region);
  const incomeTax = incomeTaxOn(jobPay + profit);
  const nationalInsurance = Math.min(
    calculateClass4Ni(profit, rules),
    calculateClass4AnnualMaximum({
      ...rules.ni.class4,
      profits: profit,
      class1AtMainRate: calculateClass1AtMainRate(jobPay, rules.ni.class1),
    }).maximum,
  );
  const takenFromPay = taxTaken ?? incomeTaxOn(jobPay);
  const tax = Math.max(0, roundPence(incomeTax + nationalInsurance - takenFromPay));
  return {
    taxYear: `${label}/${String((label + 1) % 100).padStart(2, "0")}`,
    months,
    profit: roundPence(profit),
    jobPay,
    incomeTax,
    nationalInsurance,
    takenFromPay,
    tax,
    setAside: roundPence(tax / months),
  };
}

function estimate(
  draft: SelfEmployedDraft & { month: BudgetMonth; rates: Rates },
  last: BudgetMonth,
): SelfEmployedEstimate {
  const { month: start, rates } = draft;
  const rules = getUkTaxYearRules(rates.taxYear);
  const profitOf = profitIn(draft, start, last);
  const first = taxYearStart(start);
  const years: Array<SelfEmployedYear> = [];
  const due: Array<TaxPayment> = [];
  let overpaid: TaxPayment | null = null;
  let onAccountBefore = 0;
  for (let label = first; label <= taxYearStart(last); label += 1) {
    const worked = Array.from({ length: 12 }, (_, i) => addBudgetMonths(`${label}-04`, i)).filter(
      (month) => month >= start,
    );
    const year = yearOf(
      label,
      {
        profit: worked.reduce((sum, month) => sum + profitOf(month), 0),
        months: worked.length,
        jobPay: (label === first ? draft.jobFirst : draft.jobLater) ?? 0,
        taxTaken: label === first ? draft.taxTaken : null,
      },
      rules,
      rates.region,
    );
    years.push(year);
    const { paymentOnAccount } = calculateSelfAssessmentPayments({
      taxYear: rates.taxYear,
      bill: year.tax,
      taxDeductedAtSource: year.takenFromPay,
    });
    const january = `${label + 2}-01`;
    const amount = roundPence(year.tax - 2 * onAccountBefore + paymentOnAccount);
    if (amount < 0 && january <= last) {
      overpaid = { month: january, amount: roundPence(2 * onAccountBefore - year.tax) };
    }
    due.push({ month: january, amount }, { month: `${label + 2}-07`, amount: paymentOnAccount });
    onAccountBefore = paymentOnAccount;
  }
  return {
    years,
    payments: due.filter(({ month, amount }) => amount > 0 && month <= last),
    firstAfter: due.find(({ month, amount }) => amount > 0 && month > last) ?? null,
    overpaid,
  };
}

/** The fields still missing or wrong, in the form's order. */
export function selfEmployedProblems(
  draft: SelfEmployedDraft,
  last: BudgetMonth,
  inPlan: (month: BudgetMonth | null) => boolean,
): Array<SelfEmployedField> {
  const { month, by, firstMonths, profitAfter } = draft;
  const shown = month === null ? [] : profitMonths(month, last);
  const typed = shown.map(({ field }) => ({ field, amount: firstMonths[field] ?? 0 }));
  const isEmptyRun = !isPositive(profitAfter) && typed.every(({ amount }) => amount === 0);
  const wrong: Array<[SelfEmployedField, boolean]> = [
    ["taxRates", !hasSelfEmployedRates(draft)],
    ["from", !inPlan(month)],
    ["profitBy", by === null],
    ["profit", by === "same" && !isPositive(draft.profit)],
    ["profitMonths", by === "months" && isEmptyRun],
    ...typed.map(({ field, amount }): [SelfEmployedField, boolean] => [
      field,
      by === "months" && !isZeroOrMore(amount),
    ]),
    ["profitAfter", by === "months" && !isZeroOrMore(profitAfter)],
    ["jobFirst", !isZeroOrMore(draft.jobFirst)],
    ["taxTaken", draft.taxTaken !== null && !isZeroOrMore(draft.taxTaken)],
    ["jobLater", asksLaterJobPay(draft, last) && !isZeroOrMore(draft.jobLater)],
  ];
  return wrong.flatMap(([field, isWrong]) => (isWrong ? [field] : []));
}

/** The tax on the new work and when it leaves, or null while something is missing. */
export function selfEmployedEstimate(
  draft: SelfEmployedDraft,
  thisMonth: BudgetMonth,
  last: BudgetMonth,
): SelfEmployedEstimate | null {
  const { month, rates } = draft;
  const inPlan = (value: BudgetMonth | null) =>
    value !== null && value >= thisMonth && value <= last;
  return month === null || rates === null || selfEmployedProblems(draft, last, inPlan).length > 0
    ? null
    : estimate({ ...draft, month, rates }, last);
}

function incomeRuns(draft: SelfEmployedDraft, start: BudgetMonth, last: BudgetMonth) {
  const profitOf = profitIn(draft, start, last);
  const months = profitMonths(start, last).map(({ month }) => month);
  const runs: Array<{ from: BudgetMonth; to: BudgetMonth | null; amount: number }> = [];
  for (const month of [...months, addBudgetMonths(start, months.length)]) {
    const amount = profitOf(month);
    const before = runs.at(-1);
    if (before?.amount !== amount) {
      if (before) {
        before.to = addBudgetMonths(month, -1);
      }
      runs.push({ from: month, to: null, amount });
    }
  }
  return runs.filter(({ amount }) => amount > 0);
}

/** The changes a finished form stands for: the pay that stops, the new income and its tax. */
export function selfEmployedChanges(
  draft: SelfEmployedDraft,
  thisMonth: BudgetMonth,
  last: BudgetMonth,
  newId: () => string,
  words: SelfEmployedWords,
): Array<PlanChange> | null {
  const worked = selfEmployedEstimate(draft, thisMonth, last);
  const { month } = draft;
  if (worked === null || month === null) {
    return null;
  }
  return [
    ...draft.lines.map((line) => ({
      id: newId(),
      kind: "stop" as const,
      line: line.ref,
      lineName: line.name,
      fromMonth: month,
      toMonth: null,
    })),
    ...incomeRuns(draft, month, last).map(({ from, to, amount }) =>
      spendingLine({
        id: newId(),
        name: words.newWork,
        category: BUDGET_INCOME_CATEGORY,
        isIncome: true,
        isEssential: true,
        amount,
        startMonth: from,
        endMonth: to,
      }),
    ),
    ...worked.payments.map(({ month: due, amount }) =>
      spendingLine({
        id: newId(),
        name: words.selfAssessmentTax,
        category: "bills",
        isEssential: true,
        amount,
        startMonth: due,
        endMonth: due,
      }),
    ),
  ];
}

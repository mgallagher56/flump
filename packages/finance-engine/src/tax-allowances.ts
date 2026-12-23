import type { FigureWorking } from "./figure-working.js";
import { selectIsaAllowanceDetails } from "./picture/selectors/isa-allowance-used.js";
import type { IsaAllowanceAccount } from "./picture/selectors/isa-allowance-used.js";
import { recordedTotalsForTaxYear } from "./tax-calculator.js";
import type {
  RentalShareAccount,
  TaxCalculationResult,
  TaxRecordFields,
} from "./tax-calculator.js";
import { calculateEstimatedTax, estimateInputsFor } from "./tax-estimate-inputs.js";
import type { TaxEstimateFacts, TaxEstimateMissingFact } from "./tax-estimate-inputs.js";
import type { UkTaxYear } from "./types.js";
import {
  getUkTaxYearRules,
  personalSavingsAllowanceBands,
  resolveUkTaxYear,
  roundPence,
} from "./uk-tax-year.js";

/**
 * "Your tax allowances" on the Savings page, web and phone: how much of the ISA allowance, the
 * Personal Savings Allowance and the dividend allowance the saved figures use in this tax year.
 * Facts only (advice policy R1, R2): nothing here says what is left.
 *
 * - The ISA figure is `selectIsaAllowanceDetails`: monthly saving since 6 April, so it is to date.
 * - The other two are the Self Assessment estimate's own (`calculateEstimatedTax`). They cover the
 *   whole tax year: a monthly record counts every month to 5 April. Interest or dividends the
 *   Personal Allowance or the starting rate for savings covers do not use an allowance.
 *
 * Left out, because the saved figures cannot give an honest amount: the pension annual allowance
 * (taper, money purchase allowance and carry forward are not modelled) and capital gains (no sale
 * is saved). Rules ruled by `fable-decider`, 22 December 2026.
 */

/**
 * The Capital Gains Tax annual exempt amount for an individual, for the years the panel can show.
 * 2026/27: https://www.gov.uk/capital-gains-tax/allowances; 2027/28: Budget 2026 OOTLAR Annex A
 * (both read 2026-12-22). A year missing here gets no line, never another year's amount.
 */
const CAPITAL_GAINS_EXEMPT_AMOUNT: Readonly<Partial<Record<string, number>>> = {
  "2026/27": 3000,
  "2027/28": 3000,
};

export interface IsaAllowanceUse {
  allowance: number;
  /** Paid in since 6 April, capped at the allowance; null when no adult ISA has a monthly saving. */
  used: number | null;
  /** The same before the cap, in whole pounds. */
  paidIn: number | null;
  /** An adult ISA was closed this tax year, so `used` is null: it is not known. */
  closedThisTaxYear: boolean;
  working: FigureWorking;
}

/** Why an allowance set against income cannot be worked out. Never shown as £0. */
export type IncomeAllowanceUnknown =
  /** The records could not be read (the phone with no connection). */
  | { status: "unavailable" }
  /** No income of this kind is recorded for the tax year. */
  | { status: "noRecords" }
  /** What the estimate still needs: the salary, or a self-employed person's income. */
  | { status: "missing"; missing: ReadonlyArray<TaxEstimateMissingFact> }
  /** The year's rates for this person are not published: the engine's own notice. */
  | { status: "refused"; notice: string };

export interface IncomeAllowanceKnown {
  status: "known";
  /** £0 for the Personal Savings Allowance of an additional rate taxpayer. */
  allowance: number;
  /** Covered by the allowance, in whole pounds rounded down: the full amount only when full. */
  used: number;
  /** Above the allowance, in whole pounds. */
  above: number;
  /** The recorded income, split to the penny. The parts add up to `recorded`. */
  parts: {
    recorded: number;
    personalAllowance: number;
    /** Interest only; 0 for dividends. */
    startingRate: number;
    allowance: number;
    above: number;
  };
}

export type IncomeAllowanceUse = IncomeAllowanceKnown | IncomeAllowanceUnknown;

export interface TaxAllowances {
  taxYear: UkTaxYear;
  isa: IsaAllowanceUse;
  savingsInterest: IncomeAllowanceUse;
  dividends: IncomeAllowanceUse;
  /** The Personal Savings Allowance at the basic and the higher rate; none above `noneAbove`. */
  savingsAllowance: { basic: number; higher: number; noneAbove: number };
  /** The year's Capital Gains Tax exempt amount, or null when it is not held for the year. */
  capitalGainsExemptAmount: number | null;
}

export interface TaxAllowancesInput {
  /** The open accounts. */
  accounts: ReadonlyArray<IsaAllowanceAccount & RentalShareAccount>;
  /** The ones the person closed: they still count towards the tax year they were closed in. */
  closedAccounts: ReadonlyArray<IsaAllowanceAccount & RentalShareAccount>;
  facts: Pick<
    TaxEstimateFacts,
    "employmentType" | "annualSalary" | "taxRegion" | "isSalarySacrifice"
  >;
  /** Every saved tax record, or null when they could not be read. */
  records: ReadonlyArray<TaxRecordFields> | null;
  today: Date;
}

/** The recorded income of one kind and what covers it, to the penny. */
function known(
  allowance: number,
  raw: Omit<IncomeAllowanceKnown["parts"], "recorded">,
  recorded: number,
): IncomeAllowanceKnown {
  const parts = {
    recorded: roundPence(recorded),
    personalAllowance: roundPence(raw.personalAllowance),
    startingRate: roundPence(raw.startingRate),
    allowance: roundPence(raw.allowance),
    above: roundPence(raw.above),
  };
  return {
    status: "known",
    allowance,
    used: Math.floor(parts.allowance),
    above: Math.round(parts.above),
    parts,
  };
}

const interestUse = (tax: TaxCalculationResult): IncomeAllowanceKnown =>
  known(
    tax.personalSavingsAllowance,
    {
      personalAllowance: tax.allowanceOnSavings,
      startingRate: tax.startingRateForSavingsUsed,
      allowance: tax.personalSavingsAllowanceUsed,
      above: tax.taxableSavingsInterest,
    },
    tax.savingsInterestGross,
  );

const dividendUse = (tax: TaxCalculationResult): IncomeAllowanceKnown =>
  known(
    tax.dividendAllowance,
    {
      personalAllowance: tax.allowanceOnDividends,
      startingRate: 0,
      allowance: tax.dividendAllowanceUsed,
      above: tax.taxableDividends,
    },
    tax.dividendIncomeGross,
  );

/** The allowances the saved figures use in the tax year `today` is in. UK only: callers hide it elsewhere. */
export function selectTaxAllowances({
  accounts,
  closedAccounts,
  facts,
  records,
  today,
}: TaxAllowancesInput): TaxAllowances {
  const taxYear = resolveUkTaxYear(undefined, today);
  const rules = getUkTaxYearRules(taxYear);
  const isa = selectIsaAllowanceDetails(accounts, today, closedAccounts);
  const inputs = estimateInputsFor(
    { ...facts, accounts: [...accounts, ...closedAccounts] },
    records,
    taxYear,
  );

  const allowanceOn = (
    category: "savings_interest" | "dividend_income",
    split: (result: TaxCalculationResult) => IncomeAllowanceKnown,
  ): IncomeAllowanceUse => {
    if (!records) {
      return { status: "unavailable" };
    }
    const ofKind = records.filter((r) => r.category === category);
    if (!(recordedTotalsForTaxYear(ofKind, taxYear, "savings").income > 0)) {
      return { status: "noRecords" };
    }
    if (inputs.status === "refused") {
      return { status: "refused", notice: inputs.refusal.notice };
    }
    return inputs.status === "unknown"
      ? { status: "missing", missing: inputs.missing }
      : split(calculateEstimatedTax(inputs));
  };

  return {
    taxYear,
    isa: {
      allowance: rules.isaAllowance,
      used: isa.used,
      paidIn: isa.paidIn,
      closedThisTaxYear: isa.closedThisTaxYear,
      working: isa.working,
    },
    savingsInterest: allowanceOn("savings_interest", interestUse),
    dividends: allowanceOn("dividend_income", dividendUse),
    savingsAllowance: personalSavingsAllowanceBands(rules),
    capitalGainsExemptAmount: CAPITAL_GAINS_EXEMPT_AMOUNT[taxYear] ?? null,
  };
}

import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { DEFAULT_NET_WORTH_BASIS } from "../../net-worth-basis.js";
import type { NetWorthBasis } from "../../net-worth-basis.js";
import type { RawAccount, RawAccountDetail } from "../../portfolio.js";
import type { TaxRecord } from "../../tax-calculator.js";
import type { UkTaxRegion } from "../../types.js";
import type { FigureProvenance } from "../figure.js";
import type { MissingKey, ProfileFacts } from "../input.js";

/**
 * The personas' saved net worth choices: the defaults, with pensions counted (each persona has
 * turned the pension choice on; the app leaves pensions out by default since 19 December 2026).
 */
export const PERSONA_NET_WORTH_BASIS: Readonly<NetWorthBasis> = Object.freeze({
  ...DEFAULT_NET_WORTH_BASIS,
  countPension: true,
});

/** The rows one persona feeds into the financial picture (E23 section 9.1). Data only. */
export interface PersonaFixture {
  profile: ProfileFacts;
  /**
   * What net worth counts. Personas use PERSONA_NET_WORTH_BASIS: the defaults with pensions
   * counted, the choice each persona has saved, so the hand-worked figures stay as written.
   */
  netWorthBasis: NetWorthBasis;
  accounts: Array<RawAccount>;
  details: Array<RawAccountDetail>;
  budget: Array<BudgetEntryItem>;
  taxRecords: Array<TaxRecord>;
}

/**
 * Tax amounts are never stored here: no tax vector is owner-signed yet (E23 section 10), so
 * tax expectations are status, provenance, region, record sums (plain addition) and
 * relationships between figures.
 */
export type TakeHomeExpectation =
  | {
      status: "known";
      provenance: FigureProvenance;
      assumptions: Array<string>;
      region: UkTaxRegion;
      /** True when a student loan deduction must be above zero. */
      hasStudentLoanDeduction: boolean;
      /** Employee pension deduction in pounds (plain salary x percent arithmetic). */
      pensionDeduction: number;
    }
  | { status: "unknown"; missing: Array<MissingKey>; reason: "not-set" };

export interface PortfolioExpectation {
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  consumerDebt: number;
  liquidCash: number;
  investments: number;
  pensions: number;
  property: number;
  /** The profile home estimate counted in net worth (D3); absent means 0. */
  homeEstimate?: number;
  studentLoans: number;
  mortgageBalance: number;
  debtItemIds: Array<string>;
}

export interface BudgetExpectation {
  income: number;
  essentials: number;
  savings: number;
  discretionary: number;
  surplus: number;
}

export interface TaxTrapExpectation {
  isInTaxTrap: boolean;
  isNearTaxTrap: boolean;
  adjustedNetIncome: number;
  excessOver100k: number;
  personalAllowanceTaper: number;
  /** Income tax only (D7-a named field). */
  marginalRatePct: number;
  /** Income tax plus employee NI (D7-a named field). */
  effectiveMarginalRatePct: number;
  contributionRequiredToEscape: number;
}

export interface TaxYearRecordExpectation {
  rentalIncomeGross: number;
  rentalExpensesExclInterest: number;
  rentalMortgageInterest: number;
  rentalProfitBeforeInterest: number;
  seIncomeGross: number;
  seExpenses: number;
  seProfit: number;
  savingsInterestGross: number;
  dividendIncomeGross: number;
}

export interface MonthlyHistoryExpectation {
  year: number;
  month: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
}

/** Months of cover and safe to spend. null means the engine must report the figure unknown. */
export interface CoverExpectation {
  monthsOfCover: number | null;
  /** Essentials (savings and debt rows out) plus the larger of debt minimums and debt rows. */
  essentialCommitments: number | null;
  /** Take-home less commitments and planned savings, monthly, before the weekly split. */
  safeToSpendMonthly: number | null;
}

export interface PersonaExpected {
  takeHome: TakeHomeExpectation;
  portfolio: PortfolioExpectation;
  budget: BudgetExpectation;
  cover: CoverExpectation;
}

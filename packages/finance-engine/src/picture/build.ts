import type { BudgetEntryItem } from "../ai-context-pack.js";
import { breathingRoomChoicesFromProfile } from "../breathing-room-choices.js";
import { budgetLinesInMonth } from "../budget-dates.js";
import { withClosedAccounts } from "../closed-accounts.js";
import type { FigureWorking } from "../figure-working.js";
import { FIGURE_WORKINGS_BUILT } from "../figure-workings-switch.js";
import { buildMortgageBalanceWorking } from "../mortgage.js";
import { netWorthBasisFromProfile } from "../net-worth-basis.js";
import { PortfolioSnapshot } from "../portfolio.js";
import type { RawAccount, RawAccountDetail } from "../portfolio.js";
import type { UserProfileData } from "../profile.js";
import type { TaxRecordFields } from "../tax-calculator.js";
import type { UkTaxYear } from "../types.js";
import { getUkMonth } from "../uk-tax-year-calendar.js";
import { selectPensionPotsTotal, selectPensionRateShare } from "../workplace-pension.js";
import type { PensionRateShare } from "../workplace-pension.js";
import { budgetEntryFromRow } from "./budget-rows.js";
import type { BudgetRowLike } from "./budget-rows.js";
import { figureUnknown } from "./figure.js";
import type { Figure } from "./figure.js";
import { selectHeadlineFigures } from "./headline-figures.js";
import { profileFactsFromProfile } from "./input.js";
import type { FinancialPictureInput } from "./input.js";

export { type BudgetRowLike, budgetEntryFromRow };

import { findBudgetAccountLinkOffers } from "./selectors/account-link-offers.js";
import type { BudgetAccountLinkOffer } from "./selectors/account-link-offers.js";
import type { BudgetTotals } from "./selectors/budget-totals.js";
import { selectDebtSummary } from "./selectors/debt-summary.js";
import type { DebtSummary } from "./selectors/debt-summary.js";
import { selectEstimatedTaxDue } from "./selectors/estimated-tax-due.js";
import type { EstimatedTaxDue } from "./selectors/estimated-tax-due.js";
import {
  selectFixedRateEnds,
  selectHousingCost,
  selectHousingPayment,
} from "./selectors/housing-cost.js";
import type { AccountFixedRateEnd, HousingCost, HousingPayment } from "./selectors/housing-cost.js";
import { selectHousingRoom } from "./selectors/housing-room.js";
import type { HousingRoom } from "./selectors/housing-room.js";
import { selectIsaAllowanceDetails } from "./selectors/isa-allowance-used.js";
import { withLinkedBudgetRows } from "./selectors/linked-budget-rows.js";
import type { BudgetLinkOffer, LinkedBudgetRows } from "./selectors/linked-budget-rows.js";
import { selectLoanToValue } from "./selectors/loan-to-value.js";
import type { LoanToValue } from "./selectors/loan-to-value.js";
import type { MonthsOfCover } from "./selectors/months-of-cover.js";
import { selectPensionContributionMonthly } from "./selectors/pension-contribution.js";
import { selectDebtTotals } from "./selectors/portfolio-totals.js";
import type { DebtTotals, NetWorthTotals } from "./selectors/portfolio-totals.js";
import { selectSafeToSpend } from "./selectors/safe-to-spend.js";
import type { SafeToSpend } from "./selectors/safe-to-spend.js";
import { selectSavingsTotals } from "./selectors/savings-totals.js";
import type { SavingsTotals } from "./selectors/savings-totals.js";
import { selectTakeHome } from "./selectors/take-home.js";
import type { TakeHome } from "./selectors/take-home.js";

/**
 * The derived figures every page, loader and MCP resource shows. Built once per request from
 * saved data; a page never recomputes one of these locally (E23 section 2).
 */
export interface FinancialPicture {
  takeHome: Figure<TakeHome>;
  /**
   * The budget rows every budget figure counts: the saved rows with the linked take-home and
   * housing rows in place (owner items 7 and 33b). Pages list these, so a row and its figures agree.
   */
  budgetRows: Array<BudgetEntryItem>;
  /**
   * The same rows before the month is applied: lines yet to start and lines that have ended are in,
   * each with its dates. For the pages that list them and for the months ahead; never for a figure
   * of this month.
   */
  budgetRowsEveryMonth: Array<BudgetEntryItem>;
  /** Saved rows a linked row stands in for: kept in storage, counted nowhere. */
  shadowedBudgetRowIds: Array<string>;
  /**
   * Links the budget page offers instead of making them: the person picks the row the take-home
   * pay or the saved housing payment replaces.
   */
  budgetLinkOffers: Array<BudgetLinkOffer>;
  /**
   * Rows that look like a copy of one account's monthly saving or payment: the budget page offers
   * a one-tap "link this line" for each, and links nothing on its own (audit slice 5).
   */
  budgetAccountLinkOffers: Array<BudgetAccountLinkOffer>;
  /**
   * The monthly housing payment the budget's linked housing line reads (the person's own cost),
   * or null when it is not saved. The setup wizard resolves its pending rows with it.
   */
  housingPayment: HousingPayment | null;
  budget: Figure<BudgetTotals>;
  safeToSpend: Figure<SafeToSpend>;
  monthsOfCover: Figure<MonthsOfCover>;
  netWorth: NetWorthTotals;
  debt: DebtTotals;
  /** Monthly rent or mortgage payment and its share of take-home pay (E32). */
  housingCost: Figure<HousingCost>;
  /** Monthly room before housing: take-home less non-housing essentials and debt payments (E39). */
  housingRoom: Figure<HousingRoom>;
  /** Mortgage accounts with a stored fix-end date, as of the build date (E32). */
  fixedRateEnds: Array<AccountFixedRateEnd>;
  /** Mortgage balance over the home value net worth counts (E16 PR 3). */
  loanToValue: Figure<LoanToValue>;
  /** Self assessment estimate on income outside PAYE, current tax year (C-11). */
  estimatedTaxDue: Figure<EstimatedTaxDue>;
  /** Saving and Investment accounts: balance and monthly saving at the user's share. */
  savings: SavingsTotals;
  /** Consumer debt on minimum payments only, or null when there is none. */
  debtSummary: DebtSummary | null;
  /**
   * Home's "What you owe": cards, loans, overdrafts and overdrawn current accounts, or null at £0
   * or less (`selectConsumerDebtTotal`). Shown with or without a debt account (27 November 2026).
   */
  consumerDebtTotal: number | null;
  /** ISA allowance used this tax year (an estimate from monthly saving), or null. */
  isaAllowanceUsed: number | null;
  /** An adult ISA was closed this tax year, so the allowance used is null: it is not known. */
  isaClosedThisTaxYear: boolean;
  /** Explained-figure working for the ISA allowance used figure. */
  isaAllowanceWorking: FigureWorking;
  /** Explained-figure working for total pension pots. */
  pensionPotsWorking: FigureWorking;
  /** Explained-figure working for mortgage balance, or null without a mortgage balance. */
  mortgageBalanceWorking: FigureWorking | null;
  /** Explained-figure working for Home and Debt "What you owe", or null at £0. */
  consumerDebtWorking: FigureWorking | null;
  /** Estimated employee pension contribution a month from salary and percentage, or null. */
  pensionContributionMonthly: number | null;
  /** Combined employee + employer pension rate share and its working, or null when either rate is unset. */
  pensionRateShare: PensionRateShare | null;
}

export interface BuildFinancialPictureOptions {
  taxYear?: UkTaxYear;
  /** Reuse a snapshot the caller already built from the same rows. */
  snapshot?: PortfolioSnapshot;
  /** The date date-based facts are measured from. Defaults to now; pass a fixed date in tests. */
  asOf?: Date;
}

export function buildFinancialPicture(
  input: FinancialPictureInput,
  opts: BuildFinancialPictureOptions = {},
): FinancialPicture {
  const snapshot = opts.snapshot ?? new PortfolioSnapshot(input.accounts, input.details);
  const asOf = opts.asOf ?? new Date();
  const month = getUkMonth(asOf);
  const figures = selectHeadlineFigures(input, { asOf, snapshot, taxYear: opts.taxYear });
  const { takeHome, housingPayment, linked } = figures;
  const budget = linked.rows;
  const safeToSpend = selectSafeToSpend(takeHome, budget, snapshot);
  // Outside the UK no figure is worked out from UK rules, whatever was saved while in the UK.
  const ukRules = input.profile.ukRules !== false;
  const debt = selectDebtTotals(snapshot, { ukRules });
  const isa = selectIsaAllowanceDetails(input.accounts, asOf, input.closedAccounts ?? []);
  const pensionPots = selectPensionPotsTotal(snapshot);
  return {
    takeHome,
    budgetRows: budget,
    budgetRowsEveryMonth: linked.everyMonth,
    shadowedBudgetRowIds: linked.shadowedRowIds,
    budgetLinkOffers: linked.offers,
    budgetAccountLinkOffers: findBudgetAccountLinkOffers(
      // A line with later amounts of its own cannot be linked, so it is not offered.
      budgetLinesInMonth(
        input.budget.filter((row) => !row.amountChanges?.length),
        month,
      ),
      snapshot,
      input.budget,
    ),
    housingPayment,
    budget: figures.budget,
    safeToSpend,
    monthsOfCover: figures.monthsOfCover,
    netWorth: figures.netWorth,
    debt,
    housingCost: selectHousingCost(input.profile, takeHome, snapshot, input.accounts, input.budget),
    housingRoom: selectHousingRoom(
      { takeHome, budgetRows: budget, safeToSpend, housingPayment },
      { snapshot },
    ),
    fixedRateEnds: selectFixedRateEnds(input.accounts, asOf),
    loanToValue: selectLoanToValue(snapshot),
    estimatedTaxDue: ukRules
      ? selectEstimatedTaxDue(input.profile, input.taxRecords, {
          taxYear: opts.taxYear,
          accounts: withClosedAccounts(input),
        })
      : figureUnknown([], "not-set"),
    savings: selectSavingsTotals(snapshot),
    debtSummary: selectDebtSummary(snapshot, asOf, { ukRules }),
    consumerDebtTotal: figures.consumerDebtTotal,
    consumerDebtWorking: debt.consumerDebtWorking,
    isaAllowanceUsed: ukRules ? isa.used : null,
    isaClosedThisTaxYear: ukRules && isa.closedThisTaxYear,
    isaAllowanceWorking: isa.working,
    pensionPotsWorking: pensionPots.working,
    mortgageBalanceWorking: FIGURE_WORKINGS_BUILT ? buildMortgageBalanceWorking(snapshot) : null,
    pensionContributionMonthly: ukRules ? selectPensionContributionMonthly(input.profile) : null,
    pensionRateShare: selectPensionRateShare(
      input.profile.pensionPercent,
      input.profile.pensionEmployerPercent,
    ),
  };
}

/**
 * The budget with its linked lines resolved (`withLinkedBudgetRows`), for a reader that needs the
 * rows without the rest of the picture (the MCP tools). The same sources the picture uses.
 */
export function linkedBudgetRowsFor(
  input: Pick<FinancialPictureInput, "profile" | "accounts" | "details" | "budget">,
  opts: Pick<BuildFinancialPictureOptions, "taxYear" | "snapshot" | "asOf"> & {
    takeHome?: Figure<TakeHome>;
  } = {},
): LinkedBudgetRows {
  const snapshot = opts.snapshot ?? new PortfolioSnapshot(input.accounts, input.details);
  return withLinkedBudgetRows(input.budget, {
    takeHome: opts.takeHome ?? selectTakeHome(input.profile, { taxYear: opts.taxYear }),
    housing: selectHousingPayment(input.profile, snapshot, input.accounts, input.budget),
    accounts: snapshot,
    month: getUkMonth(opts.asOf ?? new Date()),
  });
}

export interface FinancialPictureRows {
  profile?: Partial<UserProfileData> | null;
  accounts?: ReadonlyArray<RawAccount> | null;
  closedAccounts?: ReadonlyArray<RawAccount> | null;
  accountDetails?: ReadonlyArray<RawAccountDetail> | null;
  budgetEntries?: ReadonlyArray<BudgetRowLike> | null;
  taxRecords?: ReadonlyArray<TaxRecordFields> | null;
}

/**
 * The one row-to-input mapper. Web loaders, the backend and MCP all call this, so they cannot
 * map the same rows differently.
 */
export function financialPictureInputFromRows(rows: FinancialPictureRows): FinancialPictureInput {
  return {
    profile: profileFactsFromProfile(rows.profile),
    netWorthBasis: netWorthBasisFromProfile(rows.profile),
    breathingRoomChoices: breathingRoomChoicesFromProfile(rows.profile),
    accounts: Array.isArray(rows.accounts) ? [...rows.accounts] : [],
    closedAccounts: [...(rows.closedAccounts ?? [])],
    details: Array.isArray(rows.accountDetails) ? [...rows.accountDetails] : [],
    budget: Array.isArray(rows.budgetEntries) ? rows.budgetEntries.map(budgetEntryFromRow) : [],
    taxRecords: Array.isArray(rows.taxRecords) ? [...rows.taxRecords] : [],
  };
}

import type { AccountCategory } from "./account-category.js";
import { resolveBudgetEntrySharePercent } from "./budget-entry-share.js";
import { homeCardsFromPicture, homePictureFromRows } from "./home-cards.js";
import type { HomeCardsRows } from "./home-cards.js";
import {
  budgetCountsWorkedOutTakeHome,
  homeStripBudget,
  ratesNeedNotice,
  selectHomeStrip,
} from "./home-strip.js";
import type { HomeStripFirstCell } from "./home-strip.js";
import { countsTowardNetWorth, netWorthBasisFromProfile } from "./net-worth-basis.js";
import type { FinancialPicture } from "./picture/build.js";
import { budgetRowMonthly } from "./picture/selectors/budget-totals.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { ResolvedAccount } from "./portfolio.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";

/**
 * Clear view: a person's main figures as plain lists on one page (Marc, 25 Dec 2026). Web and phone
 * both draw what this returns. Every total comes from the figures the full app shows, and the lists
 * are split so their rows add up to it. Money out is what goes out and what is saved together, which
 * Budget shows apart. Facts and figures only: the words live in `@flump/copy/clearView`.
 */

/** One line of a list. */
export interface ClearViewRow {
  id: string;
  /** The person's own name for the account or budget line. */
  name: string;
  /** At the person's share, or null for a budget line whose saved figure is not set. */
  amount: number | null;
  /** The share the amount is taken at, when it is less than all of it. */
  sharePercent: number | null;
  /** An account that holds less than nothing, listed under what the person owes. */
  belowZero: boolean;
}

export interface ClearViewList {
  rows: Array<ClearViewRow>;
  /** Null when it is not known: nothing saved, or a line that is not set. Never a guess. */
  total: number | null;
}

export interface ClearViewAccountList extends ClearViewList {
  /** Accounts net worth leaves out, by the person's choice or because the money is a child's. */
  notCounted: Array<ClearViewRow>;
}

/** Home's first card without its working, which the page does not show. */
export type ClearViewMonth =
  | { kind: "leftOver" | "short" | "incomeOnly"; figure: number; leavesOut: string | null }
  | { kind: "unset" }
  | { kind: "refused"; notice: string };

/** The Self Assessment estimate, as Home's card has it. */
export interface ClearViewTax {
  /** Null when it cannot be worked out yet: `notice` or `missing` says why. */
  amount: number | null;
  /** What the estimate assumes, in the engine's words. */
  notes: ReadonlyArray<string>;
  notice: string | null;
  missing: ReadonlyArray<string>;
}

export interface ClearView {
  /** Null with no accounts. */
  netWorth: number | null;
  /** A mortgage counts and its property has no value saved, so net worth reads too low. */
  homeValueMissing: boolean;
  month: ClearViewMonth;
  /** Breathing room in months, or null when it is not known. */
  breathingRoomMonths: number | null;
  own: ClearViewAccountList;
  owe: ClearViewAccountList;
  moneyIn: ClearViewList;
  moneyOut: ClearViewList;
  /** Money put into savings is in the money out total. Budget shows the two apart. */
  moneyOutHasSavings: boolean;
  /** Totals the full app shows on their own pages. Null where the person does not use the area. */
  others: { savings: number | null; pensions: number | null; estimatedTax: ClearViewTax | null };
  /** The rates to name beside the figures, when they are not this year's confirmed ones. */
  ratesNotice: UkTaxYearContext | null;
}

const OWN_ORDER: ReadonlyArray<AccountCategory> = [
  "cash",
  "savings",
  "investments",
  "pensions",
  "property",
  "other",
  "childSavings",
];
const OWE_ORDER: ReadonlyArray<AccountCategory> = ["mortgages", "debt", "studentLoans"];

const isOwed = (account: ResolvedAccount): boolean => OWE_ORDER.includes(account.category);

function accountRow(account: ResolvedAccount, amountsHidden: boolean): ClearViewRow {
  const belowZero = !amountsHidden && account.overdrawnAmount > 0;
  return {
    id: account.id,
    name: account.name,
    amount: belowZero ? account.overdrawnAmount : account.nominalBalance,
    sharePercent: account.sharePercent < 100 ? account.sharePercent : null,
    belowZero,
  };
}

/** The accounts in a list, grouped by kind and otherwise as saved. Below zero comes last. */
function accountList(
  accounts: ReadonlyArray<ResolvedAccount>,
  order: ReadonlyArray<AccountCategory>,
  counts: (account: ResolvedAccount) => boolean,
  total: number,
  amountsHidden: boolean,
): ClearViewAccountList {
  const place = (account: ResolvedAccount) => {
    const at = order.indexOf(account.category);
    return at === -1 ? order.length : at;
  };
  const row = (account: ResolvedAccount) => accountRow(account, amountsHidden);
  const sorted = [...accounts].sort((a, b) => place(a) - place(b));
  return {
    rows: sorted.filter(counts).map(row),
    notCounted: sorted.filter((account) => !counts(account)).map(row),
    total: accounts.length > 0 ? total : null,
  };
}

function budgetList(
  budgetRows: FinancialPicture["budgetRows"],
  isIncome: boolean,
  total: number | null,
): ClearViewList {
  const rows = budgetRows
    .filter((row) => row.isIncome === isIncome)
    .map((row): ClearViewRow => {
      const share =
        row.ownership === "joint" ? resolveBudgetEntrySharePercent(row) : row.sourceSharePercent;
      return {
        id: row.id,
        name: row.name,
        amount: row.notSet ? null : budgetRowMonthly(row),
        sharePercent: typeof share === "number" && share < 100 ? share : null,
        belowZero: false,
      };
    })
    // Set-up suggests lines at £0: they are not money in or out until they have an amount.
    .filter((row) => row.amount !== 0);
  return { rows, total: rows.length > 0 ? total : null };
}

function monthOf(cell: HomeStripFirstCell): ClearViewMonth {
  if (cell.kind === "unset" || cell.kind === "refused") {
    return cell;
  }
  return { kind: cell.kind, figure: cell.figure, leavesOut: cell.leavesOut };
}

const pence = (amount: number): number => Math.round(amount * 100) / 100;

/**
 * Clear view from the saved rows, for web and phone. The caller does no sums.
 *
 * With `amountsHidden` (the phone's Hide amounts) an account is listed by its kind alone, so that
 * its list and its place never say that it is below zero. The totals stay as they are, for a page
 * that draws each one as the mask.
 */
export function selectClearViewFromRows(
  rows: HomeCardsRows,
  { amountsHidden = false }: { amountsHidden?: boolean } = {},
): ClearView {
  const home = homePictureFromRows(rows);
  const { picture, rates } = home;
  const cards = homeCardsFromPicture(rows, home);
  const { tax } = cards;
  const strip = selectHomeStrip({
    budget: homeStripBudget({ ...picture, savedRows: rows.budgetEntries }),
    // The strip's second card is not shown here: the page lists every debt and pension.
    consumerDebt: null,
    pensionPot: null,
    takeHomeRates: budgetCountsWorkedOutTakeHome(picture.takeHome, picture.budgetRows)
      ? rates
      : null,
  });

  const basis = netWorthBasisFromProfile(rows.profile);
  const counts = (account: ResolvedAccount) => countsTowardNetWorth(account.category, basis);
  const accounts = new PortfolioSnapshot([...(rows.accounts ?? [])]).getResolvedAccounts();
  const owed = accounts.filter(
    (account) => isOwed(account) || (!amountsHidden && account.overdrawnAmount > 0),
  );
  const owned = accounts.filter((account) => !owed.includes(account));
  const budget = picture.budget.status === "known" ? picture.budget.value : null;

  return {
    netWorth: accounts.length > 0 ? picture.netWorth.netWorth : null,
    homeValueMissing: picture.netWorth.leftOut.includes("homeValueMissing"),
    month: monthOf(strip.first),
    breathingRoomMonths: cards.budget.monthsOfCover,
    own: accountList(owned, OWN_ORDER, counts, picture.netWorth.totalAssets, amountsHidden),
    owe: accountList(owed, OWE_ORDER, counts, picture.netWorth.totalLiabilities, amountsHidden),
    moneyIn: budgetList(picture.budgetRows, true, budget?.income ?? null),
    moneyOut: budgetList(
      picture.budgetRows,
      false,
      budget && pence(budget.outgoings + budget.savings),
    ),
    moneyOutHasSavings: budget !== null && budget.savings > 0,
    others: {
      savings: cards.savings.balance,
      pensions: cards.pension.balance,
      estimatedTax: tax.hasData
        ? { amount: tax.due, notes: tax.notes, notice: tax.notice, missing: tax.missing }
        : null,
    },
    // The tax estimate is worked out at these rates too, whatever the budget counts.
    ratesNotice:
      tax.due !== null && rates !== null && ratesNeedNotice(rates) ? rates : strip.ratesNotice,
  };
}

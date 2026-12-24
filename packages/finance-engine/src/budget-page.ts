import { countsTowardBreathingRoom } from "./account-category.js";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { breathingRoomChoicesFromProfile } from "./breathing-room-choices.js";
import { selectBudgetChangesAhead } from "./budget-changes.js";
import type { BudgetMonthChange } from "./budget-changes.js";
import { budgetLineAt, budgetLineMonths, budgetLineTiming } from "./budget-dates.js";
import type { BudgetLineDates, BudgetMonth } from "./budget-dates.js";
import { applyBudgetEntryShare } from "./budget-entry-share.js";
import type { BudgetEntryShareInput } from "./budget-entry-share.js";
import { budgetCountsWorkedOutTakeHome } from "./home-strip.js";
import { selectBudgetFigures } from "./picture/budget-figures.js";
import { budgetEntryFromRow } from "./picture/budget-rows.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";
import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import { profileFactsFromProfile } from "./picture/input.js";
import {
  debtPaymentRowTest,
  selectBudgetAccountLinkOffers,
} from "./picture/selectors/account-link-offers.js";
import type { BudgetAccountLinkOffer } from "./picture/selectors/account-link-offers.js";
import {
  budgetGoingOut,
  budgetRowMonthly,
  DEBT_CATEGORY,
  SAVINGS_CATEGORY,
} from "./picture/selectors/budget-totals.js";
import type { BudgetTotals } from "./picture/selectors/budget-totals.js";
import type { HousingPayment } from "./picture/selectors/housing-cost.js";
import {
  accountFitsBudgetLink,
  isBudgetAccountLink,
} from "./picture/selectors/linked-budget-rows.js";
import type {
  BudgetAccountLink,
  BudgetLinkOffer,
  BudgetRowLink,
} from "./picture/selectors/linked-budget-rows.js";
import { monthsOfCoverFor, selectMonthsOfCover } from "./picture/selectors/months-of-cover.js";
import type { MonthsOfCover } from "./picture/selectors/months-of-cover.js";
import { selectSafeToSpend } from "./picture/selectors/safe-to-spend.js";
import type { SafeToSpend } from "./picture/selectors/safe-to-spend.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import type { UserProfileData } from "./profile.js";
import type { UkTaxYear } from "./types.js";
import {
  getUkCalendarDate,
  getUkMonth,
  getUkTaxYearContext,
  getUkTaxYearForDate,
  UnsupportedUkTaxYearError,
} from "./uk-tax-year-calendar.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";

/**
 * The Budget page's figures and rules (E12 S10): the sums and decisions web's Budget page made
 * outside the engine, moved here so web and the mobile app's Budget tab call one function each.
 * Facts and figures only: the words stay with each app's copy.
 */

/** Money in, not somewhere money goes: shown once, as "Money in". */
export const INCOME_CATEGORY = "income";

/** The categories every budget page lists first, in this order. */
export const STANDARD_BUDGET_CATEGORIES: ReadonlyArray<string> = [
  "housing",
  "bills",
  "expenses",
  "savings",
  INCOME_CATEGORY,
];

/** A budget row as the page holds it: a saved row, or a linked line the engine made. */
export interface BudgetPageEntry {
  id: string;
  name: string;
  category: string;
  amount: number;
  frequency: string;
  isIncome: boolean;
  isEssential: boolean;
  ownership?: string | null;
  sharePercent?: number | null;
  linked?: BudgetRowLink;
  linkAccountId?: string | null;
  notSet?: boolean;
}

/**
 * The one income predicate for the budget page: an entry is income when it is flagged as income
 * or sits in the "income" category, whatever its flag.
 */
export function isIncomeEntry(entry: { isIncome: boolean; category: string }): boolean {
  return entry.isIncome || entry.category === INCOME_CATEGORY;
}

/** True when a category holds nothing but income, so a stray spending row never hides. */
export function isIncomeCategory(
  category: string,
  entries: ReadonlyArray<{ isIncome: boolean; category: string }>,
): boolean {
  const inCategory = entries.filter((e) => e.category === category);
  if (inCategory.some((e) => !isIncomeEntry(e))) {
    return false;
  }
  return category === INCOME_CATEGORY || inCategory.length > 0;
}

/** An entry's monthly figure as a list shows it: its monthly amount at the person's share. */
export function budgetEntryShownMonthly(
  entry: Pick<BudgetPageEntry, "amount" | "frequency" | "ownership" | "sharePercent">,
): number {
  return Math.abs(budgetRowMonthly(entry));
}

/** The page's categories: the standard ones, then the person's own, then any an entry sits in. */
export function budgetPageCategories(
  customCategories: ReadonlyArray<string>,
  entries: ReadonlyArray<{ category: string }>,
): Array<string> {
  const fromEntries = entries.flatMap((e) =>
    STANDARD_BUDGET_CATEGORIES.includes(e.category) ? [] : [e.category],
  );
  return Array.from(new Set([...STANDARD_BUDGET_CATEGORIES, ...customCategories, ...fromEntries]));
}

/**
 * True for the savings category: money put by, not spent. "Where your money goes" shows it as its
 * own line after the spending categories, with no share of going out (owner answer 3B). The same
 * category `selectBudgetTotals` counts as savings.
 */
export function isSavingsCategory(category: string): boolean {
  return category === SAVINGS_CATEGORY;
}

/** One category in "Where your money goes". */
export interface BudgetCategoryRank {
  category: string;
  /** The known lines' monthly total. Not shown when `notSet`. */
  total: number;
  count: number;
  /** True when a linked line in it is not set: its total is unknown, shown as "Not set". */
  notSet: boolean;
}

/** Where a category sits in the list: the ring's slice order, then the person's own, then savings. */
const LIST_ORDER: ReadonlyArray<string> = ["housing", DEBT_CATEGORY, "bills", "expenses"];

function listPosition(category: string): number {
  if (category === SAVINGS_CATEGORY) {
    return LIST_ORDER.length + 1;
  }
  const at = LIST_ORDER.indexOf(category);
  return at < 0 ? LIST_ORDER.length : at;
}

const hasAmount = (row: BudgetCategoryRank): boolean => row.notSet || Math.round(row.total) > 0;

/**
 * Where the money goes, in one fixed order so a category keeps its place and its ring colour as
 * amounts change: housing, debt, bills, expenses, the person's own categories (largest first, ties
 * in the order given), then savings. Income categories are left out. A category with no amount (no
 * entries, or only £0 ones) is left out too, unless `keepEmpty` (the editor keeps them at the foot,
 * so they can be filled in).
 */
export function rankBudgetCategories(
  categories: ReadonlyArray<string>,
  entries: ReadonlyArray<BudgetPageEntry>,
  options: { keepEmpty?: boolean } = {},
): Array<BudgetCategoryRank> {
  const ranked = categoryTotals(categories, entries)
    .map((row, index) => ({ index, row }))
    .sort(
      (a, b) =>
        Number(hasAmount(b.row)) - Number(hasAmount(a.row)) ||
        (hasAmount(a.row)
          ? listPosition(a.row.category) - listPosition(b.row.category) || b.row.total - a.row.total
          : 0) ||
        a.index - b.index,
    )
    .map(({ row }) => row);
  return options.keepEmpty ? ranked : ranked.filter(hasAmount);
}

/** Each spending category's monthly total, in the order given (income categories left out). */
function categoryTotals(
  categories: ReadonlyArray<string>,
  entries: ReadonlyArray<BudgetPageEntry>,
): Array<BudgetCategoryRank> {
  const all = Array.from(new Set([...categories, ...entries.map((e) => e.category)])).filter(
    (category) => !isIncomeCategory(category, entries),
  );
  return all.map((category) => {
    const inCategory = entries.filter((e) => e.category === category && !isIncomeEntry(e));
    const notSet = inCategory.some((e) => e.notSet === true);
    // A linked line that is not set has no figure: never added as £0.
    const total = inCategory
      .filter((e) => e.notSet !== true)
      .reduce((s, e) => s + budgetEntryShownMonthly(e), 0);
    return {
      category,
      total: Number.isFinite(total) ? total : 0,
      count: inCategory.length,
      notSet,
    };
  });
}

/**
 * Going out each month, as the "Going out" card shows it (`budgetGoingOut`: spending only, savings
 * left out), or null while the budget is unknown (no rows, or a linked line not set: never a
 * guess). Every share of going out is a share of this figure, so the percentages and the card
 * always agree; savings carry no share.
 */
export function budgetGoingOutTotal(budget: Figure<BudgetTotals>): number | null {
  return isFigureKnown(budget) ? budgetGoingOut(budget.value) : null;
}

/** A category's or entry's share of going out, as the page shows it beside its amount. */
export interface GoingOutShare {
  /** Whole percent, rounded to the nearest (halves up). */
  percent: number;
  /** "12%", "<1%" for a share under half a percent, ">99%" for one short of the whole. */
  label: string;
}

/**
 * The one place a share of going out is worked out and rounded (owner, 20 Dec 2026): whole
 * percent, halves up. A share above £0 that rounds to 0% reads "<1%", never "0%"; one that rounds
 * to 100% while other spending exists reads ">99%", never "100%". Null when there is nothing to
 * show: an amount of £0 or less, or going out unknown or £0.
 */
export function goingOutShare(monthly: number, goingOut: number | null): GoingOutShare | null {
  if (goingOut === null || !(goingOut > 0) || !(monthly > 0) || !Number.isFinite(monthly)) {
    return null;
  }
  // Multiplied before dividing, so an exact half (£1 of £200) is 0.5 and rounds up.
  const percent = Math.round((monthly * 100) / goingOut);
  if (percent < 1) {
    return { percent, label: "<1%" };
  }
  if (percent >= 100 && monthly < goingOut) {
    return { percent, label: ">99%" };
  }
  return { percent, label: `${percent}%` };
}

/**
 * How an opened category shows one entry: a not-set line has no figure; with one entry the row's
 * own total already says it, so only the name shows; otherwise the entry's monthly figure.
 */
export type BudgetCategoryEntryFigure = { kind: "notSet" } | { kind: "amount"; monthly: number };

/** An opened category's entries (income left out), each with how its figure shows. */
export function budgetCategoryEntries<E extends BudgetPageEntry>(
  category: string,
  entries: ReadonlyArray<E>,
): Array<{ entry: E; figure: BudgetCategoryEntryFigure }> {
  const rows = entries.filter((e) => e.category === category && !e.isIncome);
  return rows.map((entry) => ({
    entry,
    // Every entry shows its own figure, a category's only one too (owner, 20 Dec 2026): it
    // carries its share of going out beside it, which the category row's figure does not say.
    figure: entry.notSet
      ? { kind: "notSet" }
      : { kind: "amount", monthly: budgetEntryShownMonthly(entry) },
  }));
}

/** A linked line as the page lists it, shaped like a saved row. */
export interface LinkedBudgetPageRow {
  id: string;
  userId: "";
  category: string;
  name: string;
  amount: number;
  frequency: "monthly";
  isIncome: boolean;
  isPrimaryIncome: false;
  isEssential: boolean;
  notes: null;
  isDefault: false;
  ownership: "sole" | "joint";
  sharePercent: number | null;
  linked: BudgetRowLink;
  linkedRowId?: string;
  linkAccountId?: string;
  notSet?: true;
  startMonth?: string;
  endMonth?: string;
  createdAt: "";
  updatedAt: "";
}

/**
 * The budget as the page lists it: the engine's `budgetRows` (saved rows with the linked lines in
 * place), each saved row as it was loaded, except that a line whose amount changes by month is at
 * that month's amount, with its changes left out. So a row on screen and the figures it adds to
 * agree. A form that edits a line reads the saved row, never this one.
 */
export function pageBudgetRows<
  T extends { id: string; amountChanges?: BudgetLineDates["amountChanges"] },
>(
  saved: ReadonlyArray<T>,
  budgetRows: ReadonlyArray<BudgetEntryItem>,
): Array<T | LinkedBudgetPageRow> {
  const byId = new Map(saved.map((e) => [e.id, e]));
  const rows: Array<T | LinkedBudgetPageRow> = [];
  for (const row of budgetRows) {
    if (row.linked) {
      rows.push({
        id: row.id,
        userId: "",
        category: row.category,
        name: row.name,
        amount: row.amount,
        frequency: "monthly",
        isIncome: row.isIncome,
        isPrimaryIncome: false,
        isEssential: row.isEssential,
        notes: null,
        isDefault: false,
        // The share the figures count it at, so the row and the totals agree.
        ownership: row.ownership === "joint" ? "joint" : "sole",
        sharePercent: row.sharePercent ?? null,
        linked: row.linked,
        ...(row.linkedRowId ? { linkedRowId: row.linkedRowId } : {}),
        ...(row.linkAccountId ? { linkAccountId: row.linkAccountId } : {}),
        ...(row.notSet ? { notSet: true as const } : {}),
        ...budgetLineMonths(row),
        createdAt: "",
        updatedAt: "",
      });
      continue;
    }
    const kept = byId.get(row.id);
    if (kept?.amountChanges?.length) {
      rows.push({ ...kept, amount: row.amount, amountChanges: [] });
    } else if (kept) {
      rows.push(kept);
    }
  }
  return rows;
}

/**
 * The lines the month leaves out, for the page to list apart from the budget: those yet to start
 * (soonest first, at their first amount) and those that have ended (latest first, at their last).
 */
export function budgetLinesOutsideMonth<
  T extends { id: string; amountChanges?: BudgetLineDates["amountChanges"] },
>(
  saved: ReadonlyArray<T>,
  everyMonth: ReadonlyArray<BudgetEntryItem>,
  month: BudgetMonth,
): { upcoming: Array<T | LinkedBudgetPageRow>; ended: Array<T | LinkedBudgetPageRow> } {
  const linesOf = (timing: "upcoming" | "ended", key: "startMonth" | "endMonth") => {
    const direction = timing === "upcoming" ? 1 : -1;
    const lines = everyMonth
      .flatMap((row) =>
        budgetLineTiming(row, month) === timing ? [{ row, at: row[key] ?? month }] : [],
      )
      .sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -direction : direction));
    return pageBudgetRows(
      saved,
      lines.map(({ row, at }) => budgetLineAt(row, at)),
    );
  };
  return { upcoming: linesOf("upcoming", "startMonth"), ended: linesOf("ended", "endMonth") };
}

/**
 * The dates to say under a listed entry. `row` is the entry as listed; `saved` is its saved row,
 * which holds the later amounts, or undefined for a line Flump adds. Later amounts are at the
 * person's share, as the figure beside them. `madeFromSavedFigure` marks a line Flump adds.
 */
export function listedEntryDates(
  row: BudgetLineDates & {
    frequency: string;
    linked?: string | null;
    linkedRowId?: string | null;
  },
  saved: (BudgetLineDates & BudgetEntryShareInput & { frequency: string }) | undefined,
): BudgetLineDates & { frequency: string; madeFromSavedFigure: boolean } {
  const { startMonth, endMonth, frequency, amountChanges } = saved ?? row;
  return {
    startMonth,
    endMonth,
    frequency,
    amountChanges: amountChanges?.map((change) => ({
      ...change,
      amount: applyBudgetEntryShare(change.amount, saved ?? {}),
    })),
    madeFromSavedFigure: Boolean(row.linked) && !row.linkedRowId,
  };
}

/** An account as the page needs it to name a linked line: its id, name and stored type. */
export interface BudgetLinkableAccount {
  id: string;
  name: string;
  type: string;
}

/**
 * The account a savings or debt line reads, when it still exists and still fits the line. Null
 * for any other line, or when the account was deleted or changed type.
 */
export function linkedAccountFor<A extends { id: string; type: string }>(
  entry: { linked?: BudgetRowLink; linkAccountId?: string | null },
  accounts: ReadonlyArray<A>,
): A | null {
  if (!isBudgetAccountLink(entry.linked) || !entry.linkAccountId) {
    return null;
  }
  const account = accounts.find((a) => a.id === entry.linkAccountId);
  return account && accountFitsBudgetLink(entry.linked, account.type) ? account : null;
}

/** Where a linked line's figure comes from, or why it has none. */
export type LinkedBudgetSource =
  | { kind: "housingNotSet" }
  | { kind: "accountGone" }
  | { kind: "accountNotSet"; link: BudgetAccountLink; accountName: string }
  | { kind: "fromAccount"; link: BudgetAccountLink; accountName: string };

/** The source of a linked line, as a kind and an account name; null when there is nothing to say. */
export function linkedBudgetSource(
  entry: { linked?: BudgetRowLink; linkAccountId?: string | null; notSet?: boolean },
  accounts: ReadonlyArray<BudgetLinkableAccount>,
): LinkedBudgetSource | null {
  if (!isBudgetAccountLink(entry.linked)) {
    return entry.notSet ? { kind: "housingNotSet" } : null;
  }
  const account = linkedAccountFor(entry, accounts);
  if (!account) {
    return { kind: "accountGone" };
  }
  return {
    kind: entry.notSet ? "accountNotSet" : "fromAccount",
    link: entry.linked,
    accountName: account.name,
  };
}

/** The not-set or refused prompt the overview's headline shows in place of a figure. */
export type BudgetOverviewPrompt =
  | { kind: "refused"; notice: string }
  | { kind: "takeHomeNotSet" }
  /** Outside the UK: the take-home is only ever typed, so there is no salary to ask for. */
  | { kind: "typedTakeHomeNotSet" }
  | { kind: "housingNotSet" };

/** The line under the headline: safe to spend, or what to add to see it. */
export type BudgetOverviewSubline = "safeToSpend" | "addSalary" | "addTakeHome" | "addEssentials";

export interface BudgetOverviewFacts {
  hasIncome: boolean;
  /** Money in each month, or null without an income row. */
  income: number | null;
  /** Left over each month (negative when short); 0 when unknown. */
  surplus: number;
  /** The headline figure: left over, or how short, as a positive amount; null without income. */
  heroFigure: number | null;
  isShort: boolean;
  /** Bills and spending each month (savings left out), or null when the budget is unknown. */
  goingOut: number | null;
  /**
   * Saved each month: the budget's savings rows, its own figure beside going out (owner answer
   * 3B). They still count against left over. Null when the budget is unknown. Signed, not clamped:
   * a savings row entered below £0 (money taken out of savings) adds to left over, so clamping
   * would break money in less going out less saved. Surfaces show the Saved figure, its working
   * and the notes that name it only when it is above £0.
   */
  saved: number | null;
  safeToSpendMonthly: number | null;
  /** True when safe to spend is unknown for want of a salary fact, not a budget one. */
  salaryMissing: boolean;
  /** What the left over leaves out, as one line, or null. */
  leavesOut: string | null;
  prompt: BudgetOverviewPrompt | null;
  /** Null while a prompt stands in for the figure. */
  subline: BudgetOverviewSubline | null;
  /** Both supporting figures are unknown and no prompt is shown: one prompt stands in for them. */
  supportingUnknown: boolean;
  /** Whether the "money in minus going out" line shows. */
  showsEquation: boolean;
}

/** The overview's facts from the budget's figures. */
export function selectBudgetOverview(picture: {
  budget: Figure<BudgetTotals>;
  safeToSpend: Figure<SafeToSpend>;
  budgetRows?: ReadonlyArray<Pick<BudgetEntryItem, "linked" | "notSet">>;
  takeHome?: Figure<TakeHome>;
}): BudgetOverviewFacts {
  const budget = isFigureKnown(picture.budget) ? picture.budget.value : null;
  const leavesOut =
    isFigureKnown(picture.budget) && picture.budget.assumptions?.length
      ? picture.budget.assumptions.join(" ")
      : null;
  const goingOut = budgetGoingOutTotal(picture.budget);
  const safeToSpend = isFigureKnown(picture.safeToSpend) ? picture.safeToSpend.value : null;
  const salaryMissing =
    !isFigureKnown(picture.safeToSpend) &&
    picture.safeToSpend.missing.some((key) => !key.startsWith("budget"));
  // Outside the UK the missing pay fact is the typed take-home, never a salary.
  const typesTakeHome =
    picture.takeHome !== undefined &&
    !isFigureKnown(picture.takeHome) &&
    picture.takeHome.missing.includes("monthlyTakeHome");
  // Without an income row, income and what is left over are unknown.
  const hasIncome = budget?.hasIncome === true;
  const surplus = budget?.surplus ?? 0;
  const isShort = hasIncome && surplus < 0;
  // A linked line whose saved fact is not set leaves the totals unknown (never £0).
  const notSetLinks = new Set(
    (picture.budgetRows ?? []).filter((row) => row.notSet).map((row) => row.linked),
  );
  // Take-home refused because the year's rates are not published: the engine's one line.
  const takeHomeRefusal =
    picture.takeHome &&
    !isFigureKnown(picture.takeHome) &&
    picture.takeHome.reason === "rates-not-published"
      ? (picture.takeHome.notice ?? null)
      : null;
  const prompt: BudgetOverviewPrompt | null =
    notSetLinks.has("take_home") && takeHomeRefusal
      ? { kind: "refused", notice: takeHomeRefusal }
      : notSetLinks.has("take_home")
        ? { kind: typesTakeHome ? "typedTakeHomeNotSet" : "takeHomeNotSet" }
        : notSetLinks.has("housing")
          ? { kind: "housingNotSet" }
          : null;
  const subline: BudgetOverviewSubline | null = prompt
    ? null
    : safeToSpend
      ? "safeToSpend"
      : salaryMissing
        ? typesTakeHome
          ? "addTakeHome"
          : "addSalary"
        : "addEssentials";
  return {
    hasIncome,
    income: hasIncome ? (budget?.income ?? 0) : null,
    surplus,
    heroFigure: hasIncome ? Math.abs(surplus) : null,
    isShort,
    goingOut,
    saved: budget ? budget.savings : null,
    safeToSpendMonthly: safeToSpend ? safeToSpend.monthly : null,
    salaryMissing,
    leavesOut,
    prompt,
    subline,
    supportingUnknown: !hasIncome && goingOut === null && !prompt,
    showsEquation: hasIncome || goingOut !== null,
  };
}

/**
 * True when there is no budget to show yet: no saved rows, or only rows of £0 with none linked to
 * a saved fact and none with an amount from a later month. A linked row stores £0 and reads its figure elsewhere, so it is a budget line
 * whatever its stored amount. Web's empty state and the phone's both read it.
 */
export function isBudgetEmpty(
  rows: ReadonlyArray<
    | {
        amount?: unknown;
        linkKind?: unknown;
        amountChanges?: ReadonlyArray<{ amount: unknown }> | null;
      }
    | null
    | undefined
  >,
): boolean {
  const saved = rows.filter((row) => row != null);
  const hasLaterAmount = (row: (typeof saved)[number]) =>
    (row.amountChanges ?? []).some((change) => Number(change.amount) > 0);
  if (saved.some((row) => Boolean(row.linkKind) || hasLaterAmount(row))) {
    return false;
  }
  const total = saved.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  return total === 0;
}

/** Why a spending row always counts in breathing room, or null when its switch can change. */
export type BreathingRoomFixedReason = "housing" | "debt";

export function breathingRoomFixedReason(
  entry: { linked?: BudgetRowLink; category: string },
  /** True when the row pays a debt though it is saved in another category (`debtPaymentRowTest`). */
  paysDebt = false,
): BreathingRoomFixedReason | null {
  if (entry.linked === "housing") {
    return "housing";
  }
  if (entry.category === DEBT_CATEGORY || paysDebt) {
    return "debt";
  }
  return null;
}

export interface BreathingRoomBasisFacts<A, E> {
  /** Current, savings and investment accounts, each at its latest balance and never below £0. */
  drawOn: Array<{ account: A; balance: number }>;
  /** Spending rows above £0 a month, each with whether it counts and why it always does. */
  spending: Array<{
    entry: E;
    monthly: number;
    fixedReason: BreathingRoomFixedReason | null;
    counted: boolean;
  }>;
  /** How many spending rows count. */
  counted: number;
  /** Income rows above £0 a month, which the person may choose to keep. */
  income: Array<{ entry: E; monthly: number }>;
}

/** "What Breathing room counts": the accounts it draws on and the spending it covers. */
export function selectBreathingRoomBasis<A extends RawAccount, E extends BudgetPageEntry>(
  entries: ReadonlyArray<E>,
  accounts: ReadonlyArray<A>,
  details: ReadonlyArray<RawAccountDetail>,
): BreathingRoomBasisFacts<A, E> {
  const snapshot = new PortfolioSnapshot([...accounts], [...details]);
  // The engine's own rule for money to draw on, as the saved figure counts it.
  const drawOn = accounts.flatMap((account) => {
    const category = account.id ? snapshot.getAccount(account.id)?.category : undefined;
    return category !== undefined && countsTowardBreathingRoom(category)
      ? [{ account, balance: Math.max(0, snapshot.getLatestBalance(account.id ?? "")) }]
      : [];
  });
  const paysDebt = debtPaymentRowTest(snapshot);
  const spending = entries.flatMap((entry) => {
    // `> 0`, not `<= 0` negated, so a NaN monthly figure stays left out as before.
    if (!(!isIncomeEntry(entry) && budgetRowMonthly(entry) > 0)) {
      return [];
    }
    const fixedReason = breathingRoomFixedReason(entry, paysDebt(entry));
    return [
      {
        entry,
        monthly: budgetRowMonthly(entry),
        fixedReason,
        counted: entry.isEssential || fixedReason !== null,
      },
    ];
  });
  const income = entries.flatMap((entry) => {
    const monthly = entry.isIncome && !entry.notSet ? budgetRowMonthly(entry) : 0;
    return monthly > 0 ? [{ entry, monthly }] : [];
  });
  return { drawOn, spending, counted: spending.filter((s) => s.counted).length, income };
}

/** The illustration's inputs. None is saved. */
export interface RunwayScenarioInputs {
  includedAccounts?: Readonly<Record<string, boolean>>;
  keptIncome?: Readonly<Record<string, boolean>>;
  severanceLump?: number;
  extraMonthlyCut?: number;
}

/** The highest lump sum the illustration takes. */
export const RUNWAY_LUMP_MAX = 100_000;

/** A lump sum held between £0 and £100,000. */
export function clampRunwayLump(value: number): number {
  return Math.max(0, Math.min(RUNWAY_LUMP_MAX, value));
}

/** A monthly cut held at £0 or more. */
export function clampRunwayCut(value: number): number {
  return Math.max(0, value);
}

/** What the illustration starts from: the saved figure, its accounts, income and spending rows. */
export interface RunwaySetup<A, E> {
  /** The saved figure, or null when it is unknown. */
  saved: MonthsOfCover | null;
  /** Debt minimums the saved figure counts that are not budget rows. */
  debtNotInBudget: number;
  /** The accounts the saved figure draws on, each with its latest balance. */
  poolAccounts: Array<{ account: A; balance: number }>;
  /** Income rows the person typed (no linked line): kept only when switched on. */
  otherIncome: Array<{ entry: E; monthly: number }>;
  /** Spending and savings rows. */
  expenses: Array<{ entry: E; monthly: number }>;
  /** Every account the saved figure draws on switched on; one the person left out, off. */
  defaultAccounts: Record<string, boolean>;
  /** Income rows off (income stopping is the question), except those the person keeps. */
  defaultIncome: Record<string, boolean>;
  /** The rows the saved figure counts: essential ones and debt payments. */
  defaultExpenses: Record<string, boolean>;
}

/** The illustration's setup from the saved figure and the page's rows. */
export function runwaySetup<A extends RawAccount & { id: string }, E extends BudgetPageEntry>(
  baseline: Figure<MonthsOfCover>,
  entries: ReadonlyArray<E>,
  accounts: ReadonlyArray<A>,
  details: ReadonlyArray<RawAccountDetail>,
): RunwaySetup<A, E> {
  const saved = isFigureKnown(baseline) ? baseline.value : null;
  const snapshot = new PortfolioSnapshot([...accounts], [...details]);
  const categoryOf = (id: string) => snapshot.getAccount(id)?.category;
  const poolAccounts = accounts.flatMap((account) => {
    const category = categoryOf(account.id);
    return category !== undefined && countsTowardBreathingRoom(category)
      ? [{ account, balance: snapshot.getLatestBalance(account.id) }]
      : [];
  });
  const excluded = new Set(saved?.choices.excludedAccountIds ?? []);
  const keptIds = new Set(saved?.choices.keptIncomeIds ?? []);
  const paysDebt = debtPaymentRowTest(snapshot);
  // Take-home pay is the income that stops, so a linked line is left out unless the person chose
  // to keep it in Breathing room's choices.
  const otherIncome = entries.flatMap((entry) =>
    entry.isIncome && (!entry.linked || keptIds.has(entry.id))
      ? [{ entry, monthly: budgetRowMonthly(entry) }]
      : [],
  );
  const expenses = entries.flatMap((entry) =>
    entry.isIncome ? [] : [{ entry, monthly: budgetRowMonthly(entry) }],
  );
  return {
    saved,
    debtNotInBudget: saved
      ? Math.max(0, saved.commitments.debtCommitment - saved.commitments.budgetDebtPayments)
      : 0,
    poolAccounts,
    otherIncome,
    expenses,
    // Each account starts as the saved figure has it: on unless the person left it out.
    defaultAccounts: Object.fromEntries(
      poolAccounts.map(({ account }) => [account.id, !excluded.has(account.id)]),
    ),
    // Income starts as the saved figure has it: off unless the person chose to keep it.
    defaultIncome: Object.fromEntries(
      otherIncome.map(({ entry }) => [entry.id, keptIds.has(entry.id)]),
    ),
    // Debt-payment rows always count in the saved figure, whatever their essential flag.
    defaultExpenses: Object.fromEntries(
      expenses.map(({ entry }) => [entry.id, entry.isEssential || paysDebt(entry)]),
    ),
  };
}

export interface RunwayIllustration {
  /** The accounts switched on, each at no less than £0. */
  totalPool: number;
  /** The other income kept, a month. */
  totalKeptIncome: number;
  /** The spending counted, a month. */
  totalSelectedExpenses: number;
  /** Money to draw on in the illustration. */
  pool: number;
  /** What is paid out each month in the illustration, never below £0. */
  monthlyBurn: number;
  /** Breathing room in months, or null when nothing is paid each month. */
  months: number | null;
  /** True when any input differs from where the illustration starts. */
  isModified: boolean;
}

function sameFlags(
  current: Readonly<Record<string, boolean>>,
  defaults: Readonly<Record<string, boolean>>,
): boolean {
  return Object.keys(defaults).every((id) => (current[id] ?? defaults[id]) === defaults[id]);
}

/**
 * The illustration from its setup and inputs. It starts from the saved figure's own two numbers
 * and applies only what the person changed, so an untouched zone shows exactly the saved figure.
 * Missing flags take their default; the lump sum and cut are clamped.
 */
export function runwayIllustration<A extends { id: string }, E extends { id: string }>(
  setup: RunwaySetup<A, E>,
  inputs: RunwayScenarioInputs = {},
): RunwayIllustration {
  const included = { ...setup.defaultAccounts, ...(inputs.includedAccounts ?? {}) };
  const kept = { ...setup.defaultIncome, ...(inputs.keptIncome ?? {}) };
  const severanceLump = clampRunwayLump(inputs.severanceLump ?? 0);
  const extraMonthlyCut = clampRunwayCut(inputs.extraMonthlyCut ?? 0);
  const poolOf = (flags: Readonly<Record<string, boolean>>) =>
    setup.poolAccounts
      .filter(({ account }) => flags[account.id])
      // An overdrawn account is debt, not negative cash (as in the saved figure).
      .reduce((s, { balance }) => s + Math.max(0, balance), 0);
  const totalPool = poolOf(included);
  const totalKeptIncome = setup.otherIncome
    .filter(({ entry }) => kept[entry.id])
    .reduce((s, { monthly }) => s + monthly, 0);
  // Which spending counts is each entry's saved Essential flag, so it is always the default.
  const totalSelectedExpenses = setup.expenses
    .filter(({ entry }) => setup.defaultExpenses[entry.id])
    .reduce((s, { monthly }) => s + monthly, 0);
  const defaultPool = poolOf(setup.defaultAccounts);
  const defaultSelectedExpenses = totalSelectedExpenses;
  const { saved } = setup;
  const pool = saved
    ? Math.max(0, saved.liquidCash + (totalPool - defaultPool) + severanceLump)
    : totalPool + severanceLump;
  const monthlyBurn = Math.max(
    0,
    saved
      ? saved.monthlyEssentials +
          (totalSelectedExpenses - defaultSelectedExpenses) -
          totalKeptIncome -
          extraMonthlyCut
      : totalSelectedExpenses + setup.debtNotInBudget - totalKeptIncome - extraMonthlyCut,
  );
  return {
    totalPool,
    totalKeptIncome,
    totalSelectedExpenses,
    pool,
    monthlyBurn,
    months: monthsOfCoverFor(pool, monthlyBurn),
    isModified:
      severanceLump !== 0 ||
      extraMonthlyCut !== 0 ||
      !sameFlags(included, setup.defaultAccounts) ||
      !sameFlags(kept, setup.defaultIncome),
  };
}

/** The illustration in one call: its setup from the rows, then the outcome for the inputs. */
export function selectRunwayIllustration<
  A extends RawAccount & { id: string },
  E extends BudgetPageEntry,
>(input: {
  baseline: Figure<MonthsOfCover>;
  entries: ReadonlyArray<E>;
  accounts: ReadonlyArray<A>;
  details: ReadonlyArray<RawAccountDetail>;
  scenario?: RunwayScenarioInputs | null;
}): RunwaySetup<A, E> & RunwayIllustration {
  const setup = runwaySetup(input.baseline, input.entries, input.accounts, input.details);
  return { ...setup, ...runwayIllustration(setup, input.scenario ?? {}) };
}

/** The figures the page is built from, as `buildFinancialPicture` names them. */
export interface BudgetPageFigures {
  takeHome: Figure<TakeHome>;
  budgetRows: Array<BudgetEntryItem>;
  /** Every line whatever its dates (`LinkedBudgetRows.everyMonth`). */
  budgetRowsEveryMonth: Array<BudgetEntryItem>;
  budget: Figure<BudgetTotals>;
  safeToSpend: Figure<SafeToSpend>;
  monthsOfCover: Figure<MonthsOfCover>;
}

/** The Budget page from its figures and saved rows: the one assembly web and mobile share. */
export interface BudgetPage<A, E> extends BudgetPageFigures {
  overview: BudgetOverviewFacts;
  /** The rows the page lists: saved rows with the linked lines in place. */
  rows: Array<E | LinkedBudgetPageRow>;
  /** "Coming up": lines yet to start, soonest first, each at its first amount. */
  upcoming: Array<E | LinkedBudgetPageRow>;
  /** "Ended": lines that have finished, latest first, each at its last amount. */
  ended: Array<E | LinkedBudgetPageRow>;
  /** "What changes next": the next 12 months in which a line starts, ends or changes. */
  changesAhead: Array<BudgetMonthChange>;
  /** "Where your money goes", in its fixed order, each with its entries and their source lines. */
  categories: Array<
    BudgetCategoryRank & {
      entries: Array<{
        entry: E | LinkedBudgetPageRow;
        figure: BudgetCategoryEntryFigure;
        source: LinkedBudgetSource | null;
      }>;
    }
  >;
  basis: BreathingRoomBasisFacts<A, E | LinkedBudgetPageRow>;
  /** The illustration's starting point, with no inputs changed. */
  runway: RunwaySetup<A & { id: string }, E | LinkedBudgetPageRow> & RunwayIllustration;
}

/** The page from figures the caller already has (web's picture, or the rows' own figures). */
export function selectBudgetPage<
  A extends RawAccount & { id: string; name: string; type: string },
  E extends BudgetPageEntry,
>(input: {
  figures: BudgetPageFigures;
  saved: ReadonlyArray<E>;
  accounts: ReadonlyArray<A>;
  details: ReadonlyArray<RawAccountDetail>;
  customCategories?: ReadonlyArray<string> | null;
  /** The month the figures are for. */
  month: BudgetMonth;
}): BudgetPage<A, E> {
  const { figures, accounts, details } = input;
  const rows = pageBudgetRows(input.saved, figures.budgetRows);
  const categories = rankBudgetCategories(
    budgetPageCategories(input.customCategories ?? [], input.saved),
    rows,
  ).map((total) => ({
    ...total,
    entries: budgetCategoryEntries(total.category, rows).map((item) => ({
      ...item,
      source: linkedBudgetSource(item.entry, accounts),
    })),
  }));
  return {
    takeHome: figures.takeHome,
    budgetRows: figures.budgetRows,
    budgetRowsEveryMonth: figures.budgetRowsEveryMonth,
    budget: figures.budget,
    safeToSpend: figures.safeToSpend,
    monthsOfCover: figures.monthsOfCover,
    overview: selectBudgetOverview(figures),
    rows,
    ...budgetLinesOutsideMonth(input.saved, figures.budgetRowsEveryMonth, input.month),
    changesAhead: selectBudgetChangesAhead(figures.budgetRowsEveryMonth, input.month),
    categories,
    basis: selectBreathingRoomBasis(rows, accounts, details),
    runway: selectRunwayIllustration({
      baseline: figures.monthsOfCover,
      entries: rows,
      accounts,
      details,
    }),
  };
}

/** Today's rates context, or null before the earliest supported year. */
function ratesContextOn(today: Date): UkTaxYearContext | null {
  try {
    return getUkTaxYearContext(today);
  } catch (error) {
    if (error instanceof UnsupportedUkTaxYearError) {
      return null;
    }
    throw error;
  }
}

/**
 * The tax year the take-home is worked out in on a date: that day's rates year, as the picture
 * uses with no year given. Before the earliest supported year the calendar year is passed as it
 * is, so the take-home reads "unsupported year", as the picture does on that date. Shared with
 * `mortgage-estimates-page.ts`.
 */
export function takeHomeTaxYearOn(today: Date): UkTaxYear {
  return (ratesContextOn(today)?.ratesYear ??
    getUkTaxYearForDate(getUkCalendarDate(today))) as UkTaxYear;
}

/** The saved rows the mobile app reads, as the API returns them. */
export interface BudgetPageRows {
  accounts?: ReadonlyArray<RawAccount> | null;
  details?: ReadonlyArray<RawAccountDetail> | null;
  budgetEntries?: ReadonlyArray<BudgetRowLike | null | undefined> | null;
  profile?: (Partial<UserProfileData> & { customBudgetCategories?: unknown }) | null;
  /** The date the take-home's tax year is read from. */
  today: Date;
}

/** A saved row the page lists, mapped from the API's row. */
export type BudgetPageSavedRow = BudgetEntryItem;

/** An account as the page names it, mapped from the API's row. */
export type BudgetPageAccount = RawAccount & { id: string; name: string; type: string };

/**
 * The Budget page straight from the saved rows, for the mobile app: the same figures
 * `buildFinancialPicture` works out (`selectBudgetFigures`, `selectSafeToSpend`,
 * `selectMonthsOfCover`), then `selectBudgetPage`. The caller does no sums. `ratesContext` is
 * today's rates (for the rates sentence); `takeHomeRates` is the same only when the budget counts
 * a worked-out take-home line.
 */
export function selectBudgetPageFromRows(rows: BudgetPageRows): BudgetPage<
  BudgetPageAccount,
  BudgetPageSavedRow
> & {
  ratesContext: UkTaxYearContext | null;
  takeHomeRates: UkTaxYearContext | null;
  /** The month the figures are for (London). */
  month: BudgetMonth;
  /** How housing is paid and what it costs, or null when it is not known. */
  housingPayment: HousingPayment | null;
  /** The rows an editor lists: `rows`, with the lines yet to start and those that have ended. */
  rowsEveryMonth: Array<BudgetPageSavedRow | LinkedBudgetPageRow>;
  /** No budget to show yet (`isBudgetEmpty` over the saved rows): the empty state, never £0. */
  isEmpty: boolean;
  /** Saved figures not in the budget yet, as `FinancialPicture.budgetLinkOffers`. */
  linkOffers: Array<BudgetLinkOffer>;
  /** Rows that match an account, as `FinancialPicture.budgetAccountLinkOffers`. */
  accountLinkOffers: Array<BudgetAccountLinkOffer>;
  accounts: Array<BudgetPageAccount>;
} {
  const accounts: Array<RawAccount> = Array.isArray(rows.accounts) ? [...rows.accounts] : [];
  const details = Array.isArray(rows.details) ? [...rows.details] : [];
  const savedRows = Array.isArray(rows.budgetEntries) ? rows.budgetEntries : [];
  const budget = savedRows.flatMap((row, index) =>
    row == null ? [] : [budgetEntryFromRow(row, index)],
  );
  const snapshot = new PortfolioSnapshot(accounts, details);
  const rates = ratesContextOn(rows.today);
  const taxYear = takeHomeTaxYearOn(rows.today);
  const month = getUkMonth(rows.today);
  const figures = selectBudgetFigures(
    { profile: profileFactsFromProfile(rows.profile), accounts, budget },
    snapshot,
    { month, taxYear },
  );
  const budgetRows = figures.linked.rows;
  const custom = rows.profile?.customBudgetCategories;
  const pageAccounts = accounts.map((a) => ({
    ...a,
    id: String(a.id ?? ""),
    name: typeof a.name === "string" ? a.name : "",
    type: typeof a.type === "string" ? a.type : "",
  }));
  const page = selectBudgetPage({
    figures: {
      takeHome: figures.takeHome,
      budgetRows,
      budgetRowsEveryMonth: figures.linked.everyMonth,
      budget: figures.budget,
      safeToSpend: selectSafeToSpend(figures.takeHome, budgetRows, snapshot),
      monthsOfCover: selectMonthsOfCover(
        budgetRows,
        snapshot,
        breathingRoomChoicesFromProfile(rows.profile),
      ),
    },
    saved: budget,
    month,
    accounts: pageAccounts,
    details,
    customCategories: Array.isArray(custom)
      ? custom.filter((c): c is string => typeof c === "string")
      : [],
  });
  return {
    ...page,
    month,
    housingPayment: figures.housingPayment,
    rowsEveryMonth: pageBudgetRows(budget, figures.linked.everyMonth),
    ratesContext: rates,
    takeHomeRates: budgetCountsWorkedOutTakeHome(figures.takeHome, budgetRows) ? rates : null,
    isEmpty: isBudgetEmpty(savedRows),
    linkOffers: figures.linked.offers,
    accountLinkOffers: selectBudgetAccountLinkOffers(budget, snapshot, month),
    accounts: pageAccounts,
  };
}

import type { BudgetEntryItem } from "../ai-context-pack.js";
import type { CheckInMonth } from "../month-keys.js";
import type { NetWorthLeftOut } from "../net-worth-basis.js";
import type { SavedPay, SavedPayChange } from "../pay-history.js";
import type { ProfileFacts } from "../picture/input.js";
import type { SavingsGoalView } from "../savings-goals.js";
import type { NetWorthPoint, SnapshotAccount } from "../snapshots.js";

/** What a person chose for a chart: a `HomeChart` in @flump/api-contract without how it looks. */
export interface HomeChartChoice {
  source: string;
  /** Keys of parts taken out of the chart. */
  leftOut: ReadonlyArray<string>;
  /** Months covered: null for a chart of today, 0 for every month there is. */
  months?: number | null;
}

export type HomeChartAccount = Pick<SnapshotAccount, "id" | "type" | "name">;

/** A balance held today, at the person's share. What is owed is a positive amount. */
export interface HomeChartBalance {
  accountId: string;
  value: number;
  owed: boolean;
}

interface HomeChartReminderAccount {
  type: string;
  fixedRateEndDate?: string | null;
  promoZeroPercentUntil?: string | null;
}

export interface HomeChartWorkDay {
  /** "YYYY-MM-DD". */
  date: string;
  hours: number;
  amount: number;
}

/** Pay from the month it began. */
type HomeChartPay = Pick<SavedPayChange, "kind" | "amount" | "startMonth" | "current">;

/** The saved figures the charts are drawn from. Null for a part that could not be read. */
export interface HomeChartSavedData {
  /** The UK date, "YYYY-MM-DD". */
  today: string;
  /** Every account net worth counts, closed ones too: they count in the months before they closed. */
  accounts: ReadonlyArray<HomeChartAccount>;
  balances: ReadonlyArray<HomeChartBalance>;
  /** Net worth by month under the person's own choices, ending this month. */
  series: ReadonlyArray<NetWorthPoint>;
  /** The kinds of account the person has that net worth does not count, so no chart here does. */
  netWorthLeftOut: ReadonlyArray<NetWorthLeftOut>;
  /** Every budget line whatever its dates (`FinancialPicture.budgetRowsEveryMonth`). */
  budgetRows: ReadonlyArray<BudgetEntryItem>;
  goals: ReadonlyArray<SavingsGoalView> | null;
  reminderAccounts: ReadonlyArray<HomeChartReminderAccount>;
  /** The person has income that goes on a Self Assessment return. */
  selfAssessment: boolean;
  facts: Omit<ProfileFacts, "housingStatus" | "monthlyHousingCost" | "propertyOwnershipShare">;
  /** The pay the profile holds now. */
  pay: SavedPay | null;
  /** Oldest first. */
  payHistory: ReadonlyArray<HomeChartPay> | null;
  work: ReadonlyArray<HomeChartWorkDay> | null;
}

/** Why a chart has nothing to draw: what has to be added first, or "leftOut" when everything is. */
export type HomeChartNeed =
  | "accounts"
  | "months"
  | "threeMonths"
  | "budget"
  | "income"
  | "pay"
  | "payMonths"
  /** Outside the UK no tax is worked out, so a salary alone is not enough. */
  | "takeHome"
  | "goals"
  | "dates"
  | "work"
  /** Pay before tax: a typed take-home amount cannot be split. */
  | "salary"
  | "yearlyBills"
  | "debts"
  /** A card or loan has no interest rate saved. */
  | "debtRates"
  /** The payments do not clear what is owed within 30 years. */
  | "debtsNotCleared"
  /** The retirement plan has too little to work anything out. */
  | "retirement"
  /** The tax on the income in retirement cannot be worked out. */
  | "retirementTax"
  /** The person is at or past their retirement age. */
  | "retired"
  /** A home and its mortgage, with a value, balance, rate and years left. */
  | "mortgage"
  /** More than one property could be the one the mortgage is on. */
  | "whichHome"
  | "interestOnly"
  | "allowances"
  | "invoices"
  /** The chart's area is closed to the person, or they turned it off. */
  | "closed"
  /** Every account the chart could draw is one the person does not count in net worth. */
  | "notCounted"
  /** The mortgages are at least what the property is worth, and there is nothing else. */
  | "noEquity"
  /** The saved figures could not be read. */
  | "notRead"
  | "leftOut";

/** A part the person can leave out of a chart: an account's id or a group's key. */
export interface HomeChartPart {
  key: string;
  /** An account's or line's own name. Null for a group, which the page names. */
  name: string | null;
  /** What it stands at now. Null when it is not an amount. */
  amount: number | null;
  owed: boolean;
  /** The group an account is in, whose key also takes it out. */
  group?: string;
  /** A group's own accounts, each of which can be left out by itself. */
  within?: Array<HomeChartPart>;
}

export interface HomeChartEmpty {
  kind: "empty";
  need: HomeChartNeed;
  parts: Array<HomeChartPart>;
}

export interface HomeChartResult<Kind extends string> {
  kind: Kind;
  /** Everything the chart could count, left out or not, for the editor. */
  parts: Array<HomeChartPart>;
  /** Kinds of account the person has chosen not to count in net worth, on a chart of totals. */
  notCounted?: ReadonlyArray<NetWorthLeftOut>;
}

/** The fewest months a run of months is drawn from (UX E7). */
export const FEWEST_MONTHS = 3;

export type HomeChartMonth = CheckInMonth;

export const emptyChart = (
  need: HomeChartNeed,
  parts: Array<HomeChartPart> = [],
): HomeChartEmpty => ({ kind: "empty", need, parts });

export const roundPennies = (n: number): number => Math.round(n * 100) / 100 || 0;

export const sumOf = (amounts: ReadonlyArray<number>): number =>
  roundPennies(amounts.reduce((sum, amount) => sum + amount, 0));

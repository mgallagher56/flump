import type { BudgetMonth } from "../budget-dates.js";
import type { BusinessCostInput, BusinessPaymentInput } from "../business-costs.js";
import type { HomeChartRows } from "../home-charts/data.js";
import type { DateAhead } from "../home-charts/dates.js";
import type { SavedRetirement } from "../home-charts/retirement.js";
import type { InvoicingKpiInvoiceInput, InvoicingKpiWorkLogInput } from "../invoicing/index.js";
import type { CheckInMonth } from "../month-keys.js";
import type { PlanChange } from "../plan-change.js";

/**
 * The saved rows the cards read. A part no card asked for, or that could not be read, is null, and
 * its card is then not drawn.
 */
export interface HomeExtraCardRows extends Pick<
  HomeChartRows,
  "accounts" | "accountDetails" | "budgetEntries" | "taxRecords"
> {
  profile?:
    | (HomeChartRows["profile"] & {
        taxPotAccountId?: string | null;
        taxPotPaymentsOnAccount?: boolean | null;
      })
    | null;
  closedAccounts?: HomeChartRows["closedAccounts"];
  goals: HomeChartRows["goals"];
  work: ReadonlyArray<InvoicingKpiWorkLogInput & { date: string }> | null;
  invoices: ReadonlyArray<InvoicingKpiInvoiceInput> | null;
  groups: ReadonlyArray<{ name: string; currency: string; yourBalance: number }> | null;
  /** Newest first. */
  plans: ReadonlyArray<{ id: string; name: string; changes: ReadonlyArray<PlanChange> }> | null;
  business: {
    name: string;
    costs: ReadonlyArray<BusinessCostInput>;
    payments: ReadonlyArray<BusinessPaymentInput>;
  } | null;
  retirement: SavedRetirement | null;
  /** The person's breathing room target counts (its area is open). */
  countsTarget: boolean;
  /** The year plan's area is open, so its page can be linked to. */
  opensYearPlan: boolean;
  now: Date;
}

export interface IncomeCard {
  key: "income";
  monthly: number;
  /** The yearly pay it is worked out from. Null when the person typed their take-home pay. */
  salary: number | null;
  /** What is kept of a month's pay before tax, 0 to 1. Null when the take-home pay was typed. */
  kept: number | null;
}

export interface LeftOverCard {
  key: "leftOver";
  income: number;
  goingOut: number;
  saved: number;
  /** Below zero when more goes out than comes in. */
  leftOver: number;
}

export interface BillsAheadCard {
  key: "billsAhead";
  /** The next bill: the largest one in the first month that has any. */
  name: string;
  amount: number;
  month: BudgetMonth;
  isOneOff: boolean;
  /** How many more are in the same month. */
  others: number;
  opensYearPlan: boolean;
  /** What the yearly and one-off bills come to in each of the next 12 months. */
  months: Array<{ month: BudgetMonth; amount: number }>;
}

export interface GoalsCard {
  key: "goals";
  name: string;
  saved: number;
  target: number;
  percent: number;
  others: Array<{ name: string; percent: number }>;
}

export interface NextDatesCard {
  key: "nextDates";
  next: DateAhead;
  others: Array<DateAhead>;
}

export interface BreathingRoomCard {
  key: "breathingRoom";
  months: number;
  /** Months, or null without a target. */
  target: number | null;
  /** How much of the target is covered, 0 to 1. Null without a target. */
  covered: number | null;
}

export interface RetirementIncomeCard {
  key: "retirementIncome";
  age: number;
  yearly: number;
  target: number | null;
  isAfterTax: boolean;
}

export interface WorkLogCard {
  key: "workLog";
  waiting: number;
  unpaidInvoices: number;
  notBilled: number;
  hoursThisMonth: number;
}

export interface TaxPotCard {
  key: "taxPot";
  bill: number;
  /** "YYYY-MM-DD". */
  dueDate: string;
  /** What the chosen account holds towards it. Null before an account is chosen. */
  setAside: number | null;
}

export interface GroupExpensesCard {
  key: "groupExpenses";
  currency: string;
  owed: number;
  owes: number;
  /** Groups in this currency that are not settled. */
  groups: Array<{ name: string; balance: number }>;
  /** Some groups that are not settled are in another currency. */
  leavesOutCurrency: boolean;
}

export interface AllowancesCard {
  key: "allowances";
  used: number;
  allowance: number;
  taxYear: string;
}

export interface SavedPlanCard {
  key: "savedPlan";
  id: string;
  name: string;
  /** Left over in an average month of the next 12. */
  withPlan: number;
  yours: number;
}

export interface BusinessCard {
  key: "business";
  name: string;
  aYear: number;
  aMonth: number;
  costs: number;
  /** What the business owes its owner. */
  owedBack: number;
}

/** One account the person follows. */
export interface AccountCard {
  key: "account";
  accountId: string;
  name: string;
  /** What is owed is a positive amount. */
  balance: number;
  owed: boolean;
  /** Recorded months, oldest first, ending on today's balance. */
  months: Array<{ month: CheckInMonth; value: number }>;
  /** Whether check-ins keep its months: a child's money is in no net worth history. */
  hasHistory: boolean;
}

export type HomeExtraCardFigures =
  | IncomeCard
  | LeftOverCard
  | BillsAheadCard
  | GoalsCard
  | NextDatesCard
  | BreathingRoomCard
  | RetirementIncomeCard
  | WorkLogCard
  | TaxPotCard
  | GroupExpensesCard
  | AllowancesCard
  | SavedPlanCard
  | BusinessCard;

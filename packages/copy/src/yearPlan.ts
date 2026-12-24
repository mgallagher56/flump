import type {
  BudgetMonth,
  MoneyInOut,
  YearPlan,
  YearPlanEnding,
  YearPlanLine,
  YearPlanMonth,
  YearPlanShortMonth,
} from "@flump/finance-engine/budget";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { budgetMonthLabel } from "./budget.js";

export const YEAR_PLAN = {
  title: "Year plan",
  description: "See your budget across twelve months.",
  loading: "Loading your year plan",
  toBudget: "Go to Budget",
  startLabel: "When your year starts",
  nextTwelve: "The next 12 months",
  april: "April is closest to the UK tax year",
  saveFailed: "We could not save that choice. Try again.",
  yearAfter: "The year after",
  yearBefore: "The year before",
  billsLabel: "Yearly bills",
  landing: "In the month they land",
  spread: "Spread over the year",
  landingWhy:
    "A bill counts in full in the month it is due. Budget counts a share of it every month, so the two can differ.",
  spreadWhy: "Every month counts a share of each yearly bill, the same as Budget.",
  monthsTitle: "Month by month",
  moneyIn: "Money in",
  goingOut: "Going out",
  saved: "Saved",
  leftOver: "Left over",
  notSet: "Not set",
  thisMonth: "This month",
  past: "From your budget as it is now",
  /** Under the twelve columns. */
  thisMonthKey: "The underlined month is this month.",
  pastKey: "Grey months have gone by and show your budget as it is now.",
  poundsKey: "Shown to the nearest pound. Open a month for the pence.",
  noIncome: "There is no money in on your budget, so what is left over is not known.",
  noLines: "Nothing in your budget counts in this month.",
  shortFrom: "Where the difference could come from",
  linked:
    "Take-home pay, housing and account payments use today's figure in every month. A change in pay, tax rates or a mortgage rate is not counted until you enter it.",
  endingTitle: "Where the year could end",
  estimate: "Estimate",
  endingBills: "Money put by for bills is not counted as set aside, because it goes out again.",
  leftOverApart: "This is separate from what is set aside.",
  lastMonth: "This is the last month shown. Open the year after to see where it could end.",
  emptyTitle: "No budget yet",
  /** The row on the phone's Budget tab. */
  row: "Twelve months side by side",
  empty: "Your twelve months show here once your budget has an entry.",
} as const;

export const MONEY_IN_OUT = {
  title: "Money in and out",
  description: "This adds up the twelve months above.",
  total: "Total",
  share: "Share of going out",
  item: "Over the year",
  once: "Once",
  /** Under the bar when more goes out than comes in. */
  againstOut: "Going out and saved",
  short: "Short over the year",
} as const;

const JANUARY_TO_DECEMBER = Array.from({ length: 12 }, (_, i) => i + 1);

const monthName = (month: number): string =>
  budgetMonthLabel(`2027-${String(month).padStart(2, "0")}`).split(" ")[0] ?? "";

/** The choices for "When your year starts". Null is the next 12 months. */
export const yearStartOptions = (
  ukRules: boolean,
): Array<{ month: number | null; label: string }> => [
  { month: null, label: YEAR_PLAN.nextTwelve },
  ...JANUARY_TO_DECEMBER.map((month) => ({
    month,
    label: ukRules && month === 4 ? YEAR_PLAN.april : monthName(month),
  })),
];

/** "January to December 2027", or "April 2027 to March 2028". */
export function monthRange(from: BudgetMonth, to: BudgetMonth): string {
  if (from === to) {
    return budgetMonthLabel(from);
  }
  const start = from.slice(0, 4) === to.slice(0, 4) ? monthName(Number(from.slice(5))) : null;
  return `${start ?? budgetMonthLabel(from)} to ${budgetMonthLabel(to)}`;
}

export const yearPlanRange = ({ months }: Pick<YearPlan, "months">): string => {
  const first = months[0];
  const last = months.at(-1);
  return first && last ? monthRange(first.month, last.month) : "";
};

/** "Mar", over a column. */
export const shortMonthName = (month: BudgetMonth): string =>
  formatMonthYear(`${month}-01`, { month: "short" }).slice(0, 3);

/** Pence for every figure of a plan once one of them has pence, so what shows adds up. */
export const yearPlanDigits = ({ months }: Pick<YearPlan, "months">): 0 | 2 =>
  months
    .flatMap((m) => [
      ...m.lines.map((line) => line.amount),
      m.short?.fromEarlierMonths ?? 0,
      m.short?.fromSavings ?? 0,
    ])
    .every(Number.isInteger)
    ? 0
    : 2;

export const yearPlanMoney = (value: number, digits: 0 | 2): string =>
  formatCurrency(value, undefined, { fractionDigits: digits });

/** "£200 left over", "Short by £400", or "Not set". */
export function monthResult(month: Pick<YearPlanMonth, "figures">, digits: 0 | 2): string {
  const { figures } = month;
  if (figures.status !== "known" || figures.value.leftOver === null) {
    return YEAR_PLAN.notSet;
  }
  return leftOverText(figures.value.leftOver, digits);
}

export const shortBy = (amount: number, digits: 0 | 2): string =>
  `Short by ${yearPlanMoney(amount, digits)}`;

export const leftOverText = (leftOver: number, digits: 0 | 2): string =>
  leftOver < 0 ? shortBy(-leftOver, digits) : `${yearPlanMoney(leftOver, digits)} left over`;

/** The bills that land in a month: "Car insurance £600", or the first of them and how many more. */
export function landsText(lines: ReadonlyArray<YearPlanLine>, digits: 0 | 2): string {
  const landing = lines.filter((line) => line.lands).sort((a, b) => b.amount - a.amount);
  const first = landing[0];
  if (!first) {
    return "";
  }
  const text = `${first.name} ${yearPlanMoney(first.amount, digits)}`;
  return landing.length === 1 ? text : `${text} and ${landing.length - 1} more`;
}

/** Where a short month's difference could come from, one sentence each. */
export function shortMonthText(
  { fromEarlierMonths, needed, fromSavings, beyondSavings }: YearPlanShortMonth,
  digits: 0 | 2,
): Array<string> {
  if (fromEarlierMonths === null || needed === null) {
    return ["An earlier month is not set, so what it leaves is not known."];
  }
  const money = (value: number) => yearPlanMoney(value, digits);
  const earlier =
    fromEarlierMonths > 0
      ? [`${money(fromEarlierMonths)} left over from earlier months, if you keep it.`]
      : [];
  if (fromSavings === null || beyondSavings === null) {
    return needed > 0 ? [...earlier, `${money(needed)} more than earlier months leave.`] : earlier;
  }
  return [
    ...earlier,
    ...(fromSavings > 0 ? [`${money(fromSavings)} from your savings accounts.`] : []),
    ...(beyondSavings > 0 ? [`${money(beyondSavings)} more than your savings in Flump.`] : []),
  ];
}

/** What the estimate is, and what it adds up. */
export function setAsideText({ from, to }: Pick<YearPlanEnding, "from" | "to">): string {
  const months = from === to ? "for that month" : `from ${budgetMonthLabel(from)}`;
  return `Set aside by the end of ${budgetMonthLabel(to)}. This adds up the savings entries in your budget ${months}.`;
}

const overText = (from: BudgetMonth, to: BudgetMonth): string =>
  `${from === to ? "in" : "from"} ${monthRange(from, to)}`;

export const leftOverOverText = ({ from, to }: Pick<YearPlanEnding, "from" | "to">): string =>
  `Left over ${overText(from, to)}`;

export const shortOverText = ({ from, to }: Pick<YearPlanEnding, "from" | "to">): string =>
  `Short ${overText(from, to)}`;

/** One sentence on what short months need, or nothing when earlier months cover them. */
export function shortMonthsNeed(needed: number | null, hasSavings: boolean, digits: 0 | 2): string {
  if (needed === null || needed <= 0) {
    return "";
  }
  const amount = yearPlanMoney(needed, digits);
  return hasSavings
    ? `Short months would need ${amount} from your savings accounts.`
    : `Short months would need ${amount} more than earlier months leave.`;
}

/** Which entries leave the year without a total. */
export function notSetText(names: ReadonlyArray<string>): string {
  const [first, ...rest] = names;
  if (first === undefined) {
    return "Part of your budget is not set, so there is no total for the year.";
  }
  const last = rest.pop();
  const list = last === undefined ? first : `${[first, ...rest].join(", ")} and ${last}`;
  return `${list} ${last === undefined ? "is" : "are"} not set in your budget, so there is no total for the year.`;
}

/** When a line runs for part of the year: "Starts September 2027", "Once in March 2027". */
export function lineDatesText({ startMonth, endMonth, oneOff }: YearPlanLine): string | undefined {
  if (oneOff) {
    return endMonth ? `${MONEY_IN_OUT.once} in ${budgetMonthLabel(endMonth)}` : MONEY_IN_OUT.once;
  }
  const parts = [
    ...(startMonth ? [`Starts ${budgetMonthLabel(startMonth)}`] : []),
    ...(endMonth ? [`Ends ${budgetMonthLabel(endMonth)}`] : []),
  ];
  return parts.length > 0 ? parts.join(". ") : undefined;
}

export const largestText = (largest: YearPlanLine, digits: 0 | 2): string =>
  `${largest.name} is the largest single entry over the year at ${yearPlanMoney(largest.amount, digits)}.`;

/** "42% of going out", under a group's name on a phone. */
export const shareText = (share: string): string => `${share} of going out`;

/** The bar in words, beside it. */
export function barText(
  { bar, income, goingOut, saved, leftOver }: MoneyInOut,
  digits: 0 | 2,
): string {
  const money = (value: number) => yearPlanMoney(value, digits);
  if (bar?.kind === "against") {
    return `${money(income)} comes in and ${money(goingOut + saved)} goes out or is saved.`;
  }
  return `Of ${money(income)} coming in, ${money(goingOut)} goes out, ${money(saved)} is saved and ${money(leftOver ?? 0)} is left over.`;
}

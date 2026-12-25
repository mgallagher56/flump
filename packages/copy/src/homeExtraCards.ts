import type { HomeExtraCard } from "@flump/api-contract";
import { formatBreathingRoomFigure } from "@flump/finance-engine/budget";
import type { AccountCard, HomeExtraCardFigures } from "@flump/finance-engine/home-extra-cards";
import { roundEstimate } from "@flump/finance-engine/savings";
import { formatCompactCurrency, formatCurrency, formatDate, formatMonthYear } from "@flump/format";
import { sentences } from "./accounts.js";
import type { HomeArea } from "./homeArrange.js";
import { dateAheadName } from "./homeCharts.js";
import { FITTED_SCALE } from "./homeLines.js";

/**
 * The words of the cards a person can add to Home (owner, 25 December 2026), for web and the phone.
 * Every figure is the engine's (`selectHomeExtraCards`); these functions only word it.
 *
 * Copy guide rules: plain en-GB, sentence case. A card says what the figure is and never judges it.
 */

/** Each card's name, what the list to add from says of it, and its place in that list. */
export const HOME_EXTRA_CARD: Readonly<
  Record<HomeExtraCard, { title: string; description: string; area: HomeArea }>
> = {
  income: {
    title: "Income",
    description: "Your take-home pay each month",
    area: "budget",
  },
  leftOver: {
    title: "Left over",
    description: "What your budget leaves each month",
    area: "budget",
  },
  billsAhead: {
    title: "Bills ahead",
    description: "Your next yearly or one-off bill",
    area: "budget",
  },
  goals: {
    title: "Savings goals",
    description: "How much of a goal you have saved",
    area: "savings",
  },
  nextDates: {
    title: "Next dates",
    description: "When rates, deals and budget lines end",
    area: "budget",
  },
  breathingRoom: {
    title: "Breathing room",
    description: "How long your savings would cover essentials",
    area: "savings",
  },
  retirementIncome: {
    title: "Retirement income",
    description: "Your estimated yearly income in retirement",
    area: "savings",
  },
  workLog: {
    title: "Work log",
    description: "Invoices waiting to be paid and work not billed",
    area: "tax",
  },
  taxPot: {
    title: "Tax pot",
    description: "What you have set aside for your next tax bill",
    area: "tax",
  },
  groupExpenses: {
    title: "Group expenses",
    description: "What you owe or are owed across your groups",
    area: "budget",
  },
  allowances: {
    title: "Tax allowances",
    description: "How much of your ISA allowance you have used",
    area: "savings",
  },
  savedPlan: {
    title: "Your saved plan",
    description: "What your newest plan would leave each month",
    area: "budget",
  },
  business: {
    title: "Your business",
    description: "What your business costs each year",
    area: "tax",
  },
};

/** The part of the list that offers a card for each account. */
export const HOME_ACCOUNT_CARDS = {
  heading: "One account",
  hint: "Follow a single account on Home.",
  area: "netWorth" as HomeArea,
} as const;

/** Where a card's one link leads. */
export type HomeExtraCardPage =
  | "income"
  | "budget"
  | "yearPlan"
  | "savings"
  | "accounts"
  | "retirement"
  | "workLog"
  | "selfAssessment"
  | "groups"
  | "plan"
  | "business"
  | "account";

export type HomeCardDrawing =
  /** How far along something is, 0 to 1. */
  | { kind: "progress"; value: number }
  /** One bar for each month, each a share of the tallest, with the one the card is about marked. */
  | { kind: "months"; bars: ReadonlyArray<number>; marked: number; summary: string }
  /** A line across the months, each point 0 to 1 up the drawing, with the words at its two ends. */
  | {
      kind: "line";
      points: ReadonlyArray<number>;
      summary: string;
      amounts: { first: string; last: string };
      months: { first: string; last: string };
    };

export interface HomeExtraCardWords {
  title: string;
  label: string;
  figure: string;
  line: string;
  /** Up to two more facts under the figure. */
  rows: Array<{ label: string; value: string }>;
  /** Null when there is nothing to draw. */
  drawing: HomeCardDrawing | null;
  badge: "estimate" | "unverified" | null;
  link: { page: HomeExtraCardPage; label: string };
}

const pounds = (amount: number, currency?: string): string =>
  formatCurrency(Math.round(amount), currency);
/** To the penny, or whole when it is whole. */
const exact = (amount: number, currency?: string): string =>
  formatCurrency(amount, currency, { fractionDigits: Number.isInteger(amount) ? 0 : 2 });
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const inMonth = (month: string): string => formatMonthYear(`${month}-01`, { month: "long" });
const share = (part: number, whole: number): number =>
  whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0;

/** A date to the day, or to the month when that is all there is. */
const when = (date: string): string =>
  date.length === 7 ? formatMonthYear(`${date}-01`) : formatDate(date);
const short = (value: number): string =>
  formatCompactCurrency(Number(Math.round(value).toPrecision(3)));

type Words = Omit<HomeExtraCardWords, "title">;
type Cards = { [Key in HomeExtraCard]: Extract<HomeExtraCardFigures, { key: Key }> };

const plain = { rows: [], drawing: null, badge: null } as const satisfies Partial<Words>;
const progress = (value: number): HomeCardDrawing => ({ kind: "progress", value });

function groupWords({
  owed,
  owes,
  currency,
  groups,
  leavesOutCurrency,
}: Cards["groupExpenses"]): Words {
  const isOwed = owed > 0;
  const across = `This is across ${count(groups.filter(({ balance }) => balance > 0 === isOwed).length, "group")}.`;
  return {
    ...plain,
    label: isOwed ? "You are owed" : "You owe",
    figure: exact(isOwed ? owed : owes, currency),
    line: sentences(
      across,
      isOwed && owes > 0 ? `You owe ${exact(owes, currency)} in others.` : "",
      leavesOutCurrency ? "Groups in another currency are not counted." : "",
    ),
    rows: groups.slice(0, 2).map(({ name, balance }) => ({
      label: name,
      value: `${balance < 0 ? "You owe " : ""}${exact(Math.abs(balance), currency)}`,
    })),
    link: { page: "groups", label: "Open groups" },
  };
}

function goalWords({ name, saved, target, percent, others }: Cards["goals"]): Words {
  return {
    ...plain,
    label: name,
    figure: pounds(saved),
    line: `Your goal is ${pounds(target)}.`,
    rows: others.map((goal) => ({ label: goal.name, value: `${goal.percent}%` })),
    drawing: progress(percent / 100),
    link: { page: "savings", label: "Open savings" },
  };
}

function datesWords({ next, others }: Cards["nextDates"]): Words {
  const page: HomeExtraCardPage =
    next.kind === "budgetLine"
      ? "budget"
      : next.kind === "selfAssessment"
        ? "selfAssessment"
        : "accounts";
  const label = {
    budget: "Open budget",
    selfAssessment: "Open Self Assessment",
    accounts: "Open accounts",
  }[page];
  return {
    ...plain,
    label: "Next date",
    figure: when(next.date),
    line: `${dateAheadName(next)}.`,
    rows: others.map((date) => ({ label: dateAheadName(date), value: when(date.date) })),
    link: { page, label },
  };
}

function billsWords(card: Cards["billsAhead"]): Words {
  const { name, amount, month, isOneOff, others, opensYearPlan, months } = card;
  const tallest = Math.max(...months.map((each) => each.amount));
  const due = `${name} is due in ${inMonth(month)}.`;
  return {
    ...plain,
    label: isOneOff ? "Next one-off bill" : "Next yearly bill",
    figure: exact(amount),
    line:
      others > 0
        ? `${due} ${others === 1 ? "1 more bill is" : `${others} more bills are`} due that month.`
        : due,
    drawing: {
      kind: "months",
      bars: months.map((each) => share(each.amount, tallest)),
      marked: months.findIndex((each) => each.month === month),
      summary: `Yearly and one-off bills in the next 12 months: ${months
        .filter((each) => each.amount > 0)
        .map((each) => `${exact(each.amount)} in ${inMonth(each.month)}`)
        .join("; ")}.`,
    },
    link: opensYearPlan
      ? { page: "yearPlan", label: "Open year plan" }
      : { page: "budget", label: "Open budget" },
  };
}

const WORDS: { [Key in HomeExtraCard]: (card: Cards[Key]) => Words } = {
  income: ({ monthly, salary, kept }) => ({
    ...plain,
    label: "Take-home pay each month",
    figure: pounds(monthly),
    line:
      salary === null
        ? "This is the take-home pay you entered."
        : `From your ${pounds(salary)} a year before tax.`,
    drawing: kept === null ? null : progress(kept),
    badge: salary === null ? null : "unverified",
    link: { page: "income", label: "Open income" },
  }),
  leftOver: ({ income, goingOut, saved, leftOver }) => ({
    ...plain,
    label: leftOver < 0 ? "Short each month" : "Left over each month",
    figure: pounds(Math.abs(leftOver)),
    line: `${pounds(income)} comes in and ${pounds(goingOut + saved)} goes out or is saved.`,
    drawing: progress(share(goingOut + saved, income)),
    link: { page: "budget", label: "Open budget" },
  }),
  billsAhead: billsWords,
  goals: goalWords,
  nextDates: datesWords,
  breathingRoom: ({ months, target, covered }) => ({
    ...plain,
    label: "Your savings would cover",
    figure: formatBreathingRoomFigure(months),
    line:
      target === null
        ? "This is how long they would pay for your essentials."
        : `Your target is ${formatBreathingRoomFigure(target)}.`,
    drawing: covered === null ? null : progress(covered),
    badge: "estimate",
    link: { page: "budget", label: "Open budget" },
  }),
  retirementIncome: ({ age, yearly, target, isAfterTax }) => ({
    ...plain,
    label: `Yearly income at ${age}`,
    figure: pounds(roundEstimate(yearly)),
    line: [
      isAfterTax ? "This is after income tax." : "This is before income tax.",
      ...(target === null ? [] : [`Your target is ${pounds(target)} a year.`]),
    ].join(" "),
    drawing: target === null ? null : progress(share(yearly, target)),
    badge: "estimate",
    link: { page: "retirement", label: "Open retirement" },
  }),
  workLog: ({ waiting, unpaidInvoices, notBilled, hoursThisMonth }) => ({
    ...plain,
    label: "Waiting to be paid",
    figure: exact(waiting),
    line:
      unpaidInvoices === 0
        ? "You have no unpaid invoices."
        : `${count(unpaidInvoices, "invoice is", "invoices are")} unpaid.`,
    rows: [
      { label: "Work not billed yet", value: exact(notBilled) },
      { label: "Hours this month", value: hoursThisMonth.toLocaleString("en-GB") },
    ],
    link: { page: "workLog", label: "Open work log" },
  }),
  taxPot: ({ bill, dueDate, setAside }) => ({
    ...plain,
    label:
      setAside === null
        ? `Estimated bill for ${formatDate(dueDate)}`
        : `Set aside for ${formatDate(dueDate)}`,
    figure: pounds(setAside ?? bill),
    line:
      setAside === null
        ? "Choose the account you keep it in on Self Assessment."
        : `The estimated bill is ${pounds(bill)}.`,
    drawing: setAside === null ? null : progress(share(setAside, bill)),
    badge: "unverified",
    link: { page: "selfAssessment", label: "Open Self Assessment" },
  }),
  groupExpenses: groupWords,
  allowances: ({ used, allowance, taxYear }) => ({
    ...plain,
    label: "ISA allowance used",
    figure: pounds(used),
    line: `The limit is ${pounds(allowance)} for the ${taxYear} tax year.`,
    drawing: progress(share(used, allowance)),
    badge: "unverified",
    link: { page: "savings", label: "Open savings" },
  }),
  savedPlan: ({ name, withPlan, yours }) => ({
    ...plain,
    label: `${withPlan < 0 ? "Short" : "Left over"} each month with ${name}`,
    figure: pounds(Math.abs(withPlan)),
    line: `Without the plan you would ${yours < 0 ? "be short by" : "have"} ${pounds(Math.abs(yours))}. Both are averages for the next 12 months.`,
    badge: "estimate",
    link: { page: "plan", label: "Open plan" },
  }),
  business: ({ name, aYear, aMonth, costs, owedBack }) => ({
    ...plain,
    label: "Regular costs each year",
    figure: pounds(aYear),
    line: `This is ${count(costs, "cost")} for ${name}.`,
    rows: [
      { label: "Each month", value: pounds(aMonth) },
      ...(owedBack > 0 ? [{ label: "To pay back to you", value: exact(owedBack) }] : []),
    ],
    link: { page: "business", label: "Open business" },
  }),
};

const wordsOf = <Key extends HomeExtraCard>(key: Key, card: Cards[Key]): Words => WORDS[key](card);

/** One card's words. */
export function homeExtraCardWords(card: HomeExtraCardFigures): HomeExtraCardWords {
  return { title: HOME_EXTRA_CARD[card.key].title, ...wordsOf(card.key, card) };
}

/** The words of a card that follows one account. */
export function homeAccountCardWords({
  name,
  balance,
  owed,
  months,
  hasHistory,
}: AccountCard): HomeExtraCardWords {
  const values = months.map(({ value }) => value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const [first] = months;
  const before = months.at(-2);
  const change = before ? balance - before.value : 0;
  return {
    ...plain,
    title: name,
    label: owed ? "Owed" : "Balance",
    figure: pounds(balance),
    line: !hasHistory
      ? "This is the balance you last saved."
      : !before
        ? "Its line shows here after your next monthly check-in."
        : Math.round(change) === 0
          ? `The same as in ${inMonth(before.month)}.`
          : `${pounds(Math.abs(change))} ${change > 0 ? "more" : "less"} than in ${inMonth(before.month)}.`,
    drawing:
      first && before
        ? {
            kind: "line",
            points: values.map((value) => (span > 0 ? (value - low) / span : 0.5)),
            summary: `${name} from ${pounds(first.value)} in ${inMonth(first.month)} to ${pounds(balance)} now. ${FITTED_SCALE}`,
            amounts: { first: short(first.value), last: short(balance) },
            months: { first: formatMonthYear(`${first.month}-01`), last: "Now" },
          }
        : null,
    link: { page: "account", label: "Open account" },
  };
}

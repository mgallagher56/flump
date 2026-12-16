/**
 * Home's net worth words (E12 S5, plan section 9.8), copied from web so both apps say the same:
 * `HomeDashboard` (the hero labels and the empty prompt), `NetWorthBasisLine`, `netWorthDelta` (the
 * change line) and `NetWorthTrendBars` (what a screen reader hears for the bars). Web's
 * `homeCopyParity.test.ts` pins each one to web's own. Replaced by `packages/copy` when P5 lands.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks. A change reads the same
 * whichever way the figure moved, and nothing grades the figure or the person (advice policy R1).
 * The figures come from the engine; these functions only format them.
 */
import type {
  NetWorthChange,
  NetWorthLeftOut,
  NetWorthTrendBar,
} from "@flump/finance-engine/net-worth";
import { formatTrendTodayLine, joinNetWorthLeftOut } from "@flump/finance-engine/net-worth";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { HIDE_AMOUNTS } from "./settings";

export const HOME = {
  /** Web's `HERO_LABEL`. */
  heroLabel: "Net worth",
  /** Web's `HERO_LABEL_WITH_HOME`: net worth counts the person's own home estimate. */
  heroLabelWithHome: "Net worth, including your home estimate",
  /** Web's hero `emptyPrompt`, with no accounts yet. Never £0. */
  emptyPrompt: "Add an account to see your net worth.",
  /** Web's `HERO_EMPTY_PROMPT_ACCOUNTS_CLOSED`: Accounts not open yet (rollout flags). */
  emptyPromptAccountsClosed: "Your net worth shows here once accounts open in Flump.",
  /** Web's Home "Your accounts" link: Accounts is reached from Home, not a default tab. */
  yourAccounts: "Your accounts",
  /** Web's hero action, opening the app's add form (E12 S8). */
  addAccount: "Add an account",
  /** Web's `CHANGE_WHAT_COUNTS`: it opens the app's own Profile settings (E12 S9). */
  changeWhatCounts: "Change what counts",
  /** Web's `HOME_VALUE_MISSING_TEXT`. */
  homeValueMissing: "Your home's value is not counted until you add an estimate.",
  /** Web's `ADD_AN_ESTIMATE`, opening the app's add form as a home estimate (E12 S8). */
  addEstimate: "Add an estimate",
  loading: "Loading your net worth",
} as const;

/**
 * The two-figure strip's words (E12 S5b, plan 9.8b), copied from web's `DashboardKpiStrip` and its
 * `KpiStrip` prompt. A shortfall changes the label only: no colour, icon or grading (R1).
 */
export const STRIP = {
  leftOver: "Left over each month",
  short: "Short each month",
  /**
   * In place of "Left over" or "Short" while amounts are hidden (E12 S18, owner decision 9 Dec
   * 2026): one label for both, so the strip does not say whether the figure is below zero.
   */
  hiddenLabel: "Balance each month",
  /** Web's `LEFT_OVER_EXPLAIN`. */
  leftOverExplain:
    "The income in your budget, minus your bills, living costs and what you put aside for savings each month.",
  /** Web's `LEFT_OVER_CAPTION`. */
  leftOverCaption: "From your budget",
  /** Web's `INCOME_ONLY_LABEL`. */
  incomeOnly: "Income in your budget",
  /**
   * Unused since the strip opened the app's budget wizard; kept while web's `homeCopyParity` test
   * pins it.
   */
  addSpending: "Add your spending on the website to see what is left over each month",
  /** Opens the Budget tab's setup wizard in the app. */
  addSpendingInApp: "Add your spending to see what is left over each month",
  owed: "What you owe",
  /** Web's `OWED_CAPTION`. */
  owedCaption: "Cards, loans and overdrafts",
  pension: "Pension pots",
  /** Web's `PENSION_CAPTION`. */
  pensionCaption: "From your accounts",
  /** Web's strip prompt when the budget is not set (`KpiStrip` `emptyPrompt.title`). */
  prompt: "Add your budget to see what is left over each month",
  /**
   * Unused since the strip opened the app's budget wizard; kept while web's `homeCopyParity` test
   * pins it.
   */
  addBudget: "Add your budget on the website",
  /** Opens the Budget tab's setup wizard in the app. */
  addBudgetInApp: "Add your budget",
  /** When only the strip's facts cannot be read (the app and Flump out of step). Mobile only. */
  loadErrorHeading: "We could not show what is left over each month",
} as const;

/** The rates context the notice reads: the engine's `UkTaxYearContext`, in its own words. */
export interface RatesContext {
  calendarYear: string;
  ratesYear: string;
  isFallback: boolean;
  kind?: "fallback" | "provisional";
}

/**
 * Web's `TaxRatesStatusBanner` sentence: which year's rates the figures use when they are not the
 * calendar year's confirmed ones. "" when they are.
 */
export function ratesNoticeSentence(rates: RatesContext): string {
  if (rates.kind === "provisional") {
    return `${rates.calendarYear} rates are provisional: announced but not yet confirmed. Figures may change.`;
  }
  if (rates.isFallback) {
    return `Using ${rates.ratesYear} rates. The ${rates.calendarYear} rates are not in Flump yet, so figures may be out of date.`;
  }
  if (rates.ratesYear !== rates.calendarYear) {
    return `Using ${rates.ratesYear} rates, not ${rates.calendarYear} rates, so figures may be out of date.`;
  }
  return "";
}

/** "October 2026" for "2026-10" (web's `formatMonth`). */
function monthLabel(month: string): string {
  return formatMonthYear(`${month}-01`, { month: "long" });
}

/** Whole pounds, already whole from the engine: "£52,100", "-£6,400". */
function pounds(value: number): string {
  return formatCurrency(value);
}

/** "minus £6,400" for a negative figure, as web's `formatMoney` speaks it; otherwise the text. */
export function spokenPounds(value: number): string {
  return pounds(value).replace(/^-/, "minus ");
}

/** Web's `leftOutSentence`: "Not counting your property, mortgage or student loan." or "". */
export function leftOutSentence(leftOut: ReadonlyArray<NetWorthLeftOut>): string {
  const items = joinNetWorthLeftOut(leftOut);
  return items ? `Not counting your ${items}.` : "";
}

/** Web's `sinceLabel`: "October", or "October 2025" when the month is not in the current year. */
export function sinceLabel(month: string, currentMonth: string): string {
  const label = monthLabel(month);
  if (label === "Not set") {
    return month;
  }
  return month.slice(0, 4) === currentMonth.slice(0, 4) ? (label.split(" ")[0] ?? label) : label;
}

type ChangeDirection = "up" | "down" | "flat";

export interface ChangeLine {
  direction: ChangeDirection;
  /** What is shown beside the arrow: "£320 since October" or "Same as October". No sign. */
  text: string;
  /** What a screen reader hears: "up £320 since October" or "same as October". */
  spoken: string;
}

/**
 * Web's `netWorthDelta` words for the engine's `selectNetWorthChange`: the arrow and its spoken
 * word carry the direction, so the text has no sign, and a fall reads like a rise.
 */
export function changeLine(change: NetWorthChange, currentMonth: string): ChangeLine {
  const since = sinceLabel(change.priorMonth, currentMonth);
  if (change.change === 0) {
    const text = `Same as ${since}`;
    return { direction: "flat", text, spoken: `same as ${since}` };
  }
  const direction = change.change > 0 ? "up" : "down";
  // The figure's size only: the arrow says which way it went.
  const text = `${pounds(change.change).replace(/^-/, "")} since ${since}`;
  return { direction, text, spoken: `${direction} ${text}` };
}

/** Web's `trendIntro`: "Net worth at your last 7 monthly check-ins, oldest first.", or one. */
export function trendIntro(count: number): string {
  return count === 1
    ? "Net worth at your latest monthly check-in."
    : `Net worth at your last ${count} monthly check-ins, oldest first.`;
}

/** Web's `todayLine`: "Today: £641,700", only when this month has no check-in yet (G8, Q3). */
export function todayLine(netWorth: number): string {
  return formatTrendTodayLine(spokenPounds(netWorth));
}

/** Web's `missedLine`: "No check-in for August 2026" or "No check-ins from July to September 2026". */
export function missedLine(missed: NonNullable<NetWorthTrendBar["missedBefore"]>): string {
  return missed.count === 1
    ? `No check-in for ${monthLabel(missed.from)}`
    : `No check-ins from ${monthLabel(missed.from)} to ${monthLabel(missed.to)}`;
}

/**
 * Web's `readoutLine`: what a tapped bar shows under the bars, "October 2026: £635,755" or
 * "Today: £641,700". Where amounts are hidden the figure is the mask, so the month alone shows.
 */
export function readoutLine(bar: NetWorthTrendBar, hidden = false): string {
  const money = hidden ? HIDE_AMOUNTS.mask : pounds(bar.netWorth);
  return bar.isToday ? formatTrendTodayLine(money) : `${monthLabel(bar.month)}: ${money}`;
}

/** Web's `barLine`: "November 2026, the latest: £52,100", a minus read as "minus". */
export function barLine(bar: NetWorthTrendBar): string {
  return `${monthLabel(bar.month)}${bar.latest ? ", the latest" : ""}: ${spokenPounds(bar.netWorth)}`;
}

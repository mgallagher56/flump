/**
 * Mortgage's "Your recorded balances" (E30 v2 V3 on the phone), copied from web's
 * `MortgageRecordedHistory` so both apps say the same. Web's `mortgageHistoryCopyParity.test.tsx`
 * pins each one to web's own. Facts, never a suggestion either way (advice policy R1); every figure
 * comes from the engine's `selectMortgageHistory`, and these functions only word it.
 */
import { mortgageHistoryMonthName } from "@flump/finance-engine/mortgage";
import type {
  MortgageHistory,
  MortgageHistorySource,
  MortgageScheduleMissing,
} from "@flump/finance-engine/mortgage";

export const MORTGAGE_HISTORY_COPY = {
  title: "Your recorded balances",
  description:
    "Your mortgage balance as recorded each month, beside the schedule, your equity and your savings.",
  scheduleTitle: "Against the repayment schedule",
  interestOnlyScheduleTitle: "Against the interest-only schedule",
  jointSchedule:
    "These are the whole loan, held jointly. Equity and savings below use your share of it, as net worth does.",
  equityTitle: "Equity over time",
  equityText: "Your property value less your mortgage balance.",
  jointEquityText: "Your share of the property value less your share of the mortgage balance.",
  balanceColumn: "Balance",
  wholeLoanColumn: "Whole loan",
  mortgageColumn: "Mortgage",
  shareColumn: "Your share of the mortgage",
  savingsTitle: "Savings and your mortgage balance",
  showSchedule: "Show balances by month",
  showEquity: "Show equity by month",
  showSavings: "Show savings by month",
  legend:
    "Carried means no balance was recorded that month, so the last one recorded is used. Saved means this month's saved balance, not yet recorded.",
  notAllRecorded: "Not all recorded",
  /** Web's table captions and column names. */
  scheduleCaption: "Recorded balance and schedule by month",
  equityCaption: "Property value, mortgage balance and equity by month",
  savingsCaption: "Savings and mortgage balance by month",
  schedule: "Schedule",
  difference: "Difference",
  property: "Property",
  equity: "Equity",
  savings: "Savings",
} as const;

/** The drawers' closing words, Show turned to Hide (the app's drawer pattern). */
export const hideLabel = (show: string): string => show.replace(/^Show/, "Hide");

type Format = (value: number) => string;

/** Web's `historySince`: "Recorded each month since January 2026." */
export const historySince = (firstMonth: string): string =>
  `Recorded each month since ${mortgageHistoryMonthName(firstMonth)}.`;

const MISSING_WORDS: Record<MortgageScheduleMissing, string> = {
  rate: "interest rate",
  payment: "monthly payment",
};

/** Web's `missingScheduleSentence`. */
const missingScheduleSentence = (missing: ReadonlyArray<MortgageScheduleMissing>): string => {
  const words = missing.map((m) => MISSING_WORDS[m]).join(" and ");
  return `There is no schedule to compare with, as your ${words} ${missing.length > 1 ? "are" : "is"} not saved.`;
};

/** Web's `scheduleSentence`: what the schedule is, or what it is missing. Never a guess. */
export const scheduleSentence = (history: MortgageHistory): string => {
  const { schedule, missing } = history.reconciliation;
  if (!schedule) {
    return missingScheduleSentence(missing);
  }
  const from = mortgageHistoryMonthName(schedule.baseMonth);
  return schedule.kind === "interest-only"
    ? `Your mortgage is interest-only, so the schedule stays at the balance recorded in ${from}.`
    : `The schedule starts from your balance recorded in ${from} and uses today's saved interest rate and monthly payment for every month.`;
};

/** Web's `differenceText`: "£108 above the schedule", worded the same either way. */
export const differenceText = (difference: number, format: Format): string => {
  if (difference === 0) {
    return "The same as the schedule";
  }
  return `${format(Math.abs(difference))} ${difference > 0 ? "above" : "below"} the schedule`;
};

/** Web's `crossoverSentence`: when savings first reached the balance, as a fact. */
export const crossoverSentence = (history: MortgageHistory): string | null => {
  const savings = history.savings;
  if (!savings) {
    return null;
  }
  const { crossover, firstReached } = savings;
  if (!firstReached) {
    return "Your savings were below your mortgage balance in every month shown.";
  }
  const reached = mortgageHistoryMonthName(firstReached.month);
  if (crossover && crossover.month === firstReached.month) {
    return `Your savings first reached your mortgage balance in ${reached}.`;
  }
  const notAll = `Your savings first reached your mortgage balance in ${reached}, a month where not every balance was recorded.`;
  return crossover
    ? `${notAll} With every balance recorded, they first reached it in ${mortgageHistoryMonthName(crossover.month)}.`
    : notAll;
};

/** Web's source words beside a figure: nothing for recorded, "Carried" or "Saved". */
export const SOURCE_WORDS: Record<MortgageHistorySource, string | undefined> = {
  recorded: undefined,
  carried: "Carried",
  saved: "Saved",
};

/** Web's `signedText`: a real minus sign below zero and, when `plus`, a plus sign above it. */
export const signedText = (value: number, format: Format, plus = false): string => {
  const sign = value < 0 ? "\u2212" : value > 0 && plus ? "+" : "";
  return `${sign}${format(Math.abs(value))}`;
};

/** Web's figure labels: "Difference in November 2026". */
export const differenceLabel = (month: string): string =>
  `Difference in ${mortgageHistoryMonthName(month)}`;
export const equityLabel = (month: string): string =>
  `Equity in ${mortgageHistoryMonthName(month)}`;
export const savingsLabel = (month: string): string =>
  `Savings in ${mortgageHistoryMonthName(month)}`;

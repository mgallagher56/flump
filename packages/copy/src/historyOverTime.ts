/**
 * Net worth history's over-time sections and its spreadsheet (E30 v2), read by web's history page
 * and the phone's, so an edit here changes both. Words only one app shows say "Web." or "Phone."
 * on their line.
 *
 * Copy guide rules: plain en-GB, sentence case. A change says which way it went, up or down,
 * and nothing grades the figure (advice policy R1). Every figure comes from the engine's
 * `selectHoldingsOverTime` and `selectDebtsOverTime`; these functions only word it.
 */
import type {
  DebtsOverTime,
  HeldGroup,
  HoldingsOverTime,
  OwedGroup,
} from "@flump/finance-engine/net-worth";
import { ACCOUNT, formatMonth, HISTORY, pounds } from "./accounts.js";

export const OVER_TIME = {
  /** The link under the chart. */
  downloadSpreadsheet: "Download spreadsheet",
  /** Phone, as the invoicing exports say it: the file or the share sheet failed. */
  downloadFailed: "We could not prepare that file. Try again.",
} as const;

export const HOLDINGS = {
  title: "Where your money is held over time",
  description: "What you own each month, split by the kind of account it is in.",
  chartTitle: "What you own by month",
  tableCaption: "What you own by month and group",
  /** Web. Read after "Show data", so the button names its chart. */
  dataName: "what you own by month",
  rest: "Everything else",
  total: "What you own",
} as const;

export const DEBTS = {
  title: "Debts over time",
  description: "What you owe each month, split by the kind of debt.",
  chartTitle: "What you owe by month",
  tableCaption: "What you owe by month",
  /** Web. Read after "Show data", so the button names its chart. */
  dataName: "what you owe by month",
  total: "What you owe",
} as const;

export const HELD_GROUP_LABELS: Record<HeldGroup, string> = {
  cash: "Cash",
  savings: "Savings",
  investments: "Investments",
  pensions: "Pensions",
  property: "Property",
  other: "Other",
};

/** A group as it reads inside a sentence: "the largest share in pensions". */
const HELD_GROUP_WORDS: Record<HeldGroup, string> = {
  cash: "cash",
  savings: "savings",
  investments: "investments",
  pensions: "pensions",
  property: "property",
  other: "other accounts",
};

export const OWED_GROUP_LABELS: Record<OwedGroup, string> = {
  debts: "Debts",
  mortgages: "Mortgages",
  studentLoans: "Student loans",
};

/** "Recorded" or "Carried forward". */
export const monthSource = (m: { carried: boolean }): string =>
  m.carried ? ACCOUNT.carriedForward : "Recorded";

/**
 * What the dots on a chart of months mean, matching when they are drawn: filled ones only when some
 * month before the last had no check-in, and an open one at the end when the last had none.
 */
export function carriedSentences(
  months: ReadonlyArray<{ month: string; carried: boolean; someCarried?: boolean }>,
  currentMonth: string,
): Array<string> {
  const end = months.at(-1);
  const endIsCurrent = end?.month === currentMonth;
  const openDot = endIsCurrent ? HISTORY.endCarried : HISTORY.endNoCheckIn;
  const endPartly = endIsCurrent && !end.carried && end.someCarried === true;
  return [
    months.slice(0, -1).some((m) => m.carried) ? HISTORY.earlierCarried : "",
    end?.carried ? openDot : "",
    endPartly ? "This month includes saved balances, not yet recorded." : "",
  ].filter(Boolean);
}

const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 0 });

/** "60%". A share of a £0 total reads "0%". */
export const formatShare = (share: number | null): string => percent.format(share ?? 0);

/** The largest share, then how carried months show. */
export function holdingsSummary(holdings: HoldingsOverTime, currentMonth: string): string {
  const { latest, largest } = holdings;
  if (!latest) {
    return "";
  }
  const share = largest ? latest.shares[largest] : null;
  const lead =
    largest && share !== null
      ? `The largest share is in ${HELD_GROUP_WORDS[largest]} (${formatShare(share)}).`
      : "What you own by group, month by month.";
  return [lead, ...carriedSentences(holdings.months, currentMonth)].join(" ");
}

/** Which way what you owe went since the first month, then how carried months show. */
export function debtsSummary(debts: DebtsOverTime, currentMonth: string): string {
  const { first, change } = debts;
  if (!first) {
    return "";
  }
  const lead =
    change === null
      ? "What you owe by kind, month by month."
      : change === 0
        ? `What you owe is the same as in ${formatMonth(first.month)}.`
        : `What you owe went ${change < 0 ? "down" : "up"} by ${pounds(Math.abs(change))} since ${formatMonth(first.month)}.`;
  return [lead, ...carriedSentences(debts.months, currentMonth)].join(" ");
}

/** "What you own in November 2026:". */
export const holdingsTotalLabel = (month: string): string =>
  `What you own in ${formatMonth(month)}:`;

/** "What you owe in November 2026:". */
export const debtsTotalLabel = (month: string): string => `What you owe in ${formatMonth(month)}:`;

/** The first and last month under a chart: "Jan" and "Dec" in one year, "Sep 25" and "Nov 26" across two. */
export const monthEnds = (first: string, last: string): [string, string] => {
  const oneYear = first.slice(0, 4) === last.slice(0, 4);
  const short = (month: string) =>
    `${formatMonth(month).slice(0, 3)}${oneYear ? "" : ` ${month.slice(2, 4)}`}`;
  return [short(first), short(last)];
};

/** A small chart's second line, under its latest amount: "from £281,000", its first month's. */
export const panelStart = (start: number): string => `from ${pounds(start)}`;

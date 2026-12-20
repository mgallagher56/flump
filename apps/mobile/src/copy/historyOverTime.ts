/**
 * Net worth history's over-time sections and its spreadsheet (E30 v2 on the phone), copied from web
 * so both apps say the same: `holdingsModel` (`HOLDINGS_COPY`, `DEBTS_COPY`, the group labels and
 * the summaries) and `SnapshotHistoryPage` (`HISTORY_COPY`'s drawer and download words). Web's
 * `historyOverTimeCopyParity.test.tsx` pins each one to web's own.
 *
 * Copy guide rules: plain en-GB, sentence case. A change reads the same whichever way it went and
 * nothing grades the figure (advice policy R1). Every figure comes from the engine's
 * `selectHoldingsOverTime` and `selectDebtsOverTime`; these functions only word it.
 */
import type {
  DebtsOverTime,
  HeldGroup,
  HoldingsOverTime,
  OwedGroup,
} from "@flump/finance-engine/net-worth";
import { formatMonth, pounds } from "./accounts";

export const OVER_TIME = {
  /** Web's quiet drawer over both sections. */
  show: "Show what you own and owe over time",
  hide: "Hide what you own and owe over time",
  /** Web's link under the chart. */
  downloadSpreadsheet: "Download spreadsheet",
  /** Mobile only, as the invoicing exports say it: the file or the share sheet failed. */
  downloadFailed: "We could not prepare that file. Try again.",
} as const;

export const HOLDINGS = {
  title: "Where your money is held over time",
  description: "What you own each month, split by the kind of account it is in.",
  chartTitle: "What you own by month",
  tableCaption: "What you own by month and group",
  rest: "Everything else",
  total: "What you own",
} as const;

export const DEBTS = {
  title: "Debts over time",
  description: "What you owe each month, split by the kind of debt.",
  chartTitle: "What you owe by month",
  tableCaption: "What you owe by month",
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

/** Web's `monthSource`: "Recorded" or "Carried forward". */
export const monthSource = (m: { carried: boolean }): string =>
  m.carried ? "Carried forward" : "Recorded";

/**
 * Web's `carriedSentences`: how the chart marks months with no check-in, in words. Earlier carried
 * months once, a carried end month as this month's saved balances, and a recorded month that holds
 * some saved balances.
 */
function carriedSentences(
  months: ReadonlyArray<{ month: string; carried: boolean; someCarried?: boolean }>,
  currentMonth: string,
): Array<string> {
  const end = months.at(-1);
  const endIsCurrent = end?.month === currentMonth;
  const endCarried = endIsCurrent && end.carried;
  const endPartly = endIsCurrent && !end.carried && end.someCarried === true;
  const earlier = months.slice(0, endCarried ? -1 : undefined).some((m) => m.carried);
  return [
    earlier ? "Months with no check-in show as dashed bars." : "",
    endCarried ? "The dashed end is this month's saved balances, not yet recorded." : "",
    endPartly ? "This month's bar includes saved balances, not yet recorded." : "",
  ].filter(Boolean);
}

const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 0 });

/** Web's `formatShare`: "60%". A share of a £0 total reads "0%". */
export const formatShare = (share: number | null): string => percent.format(share ?? 0);

/** Web's `holdingsSummary`: the largest share, then how carried months show. */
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

/** Web's `debtsSummary`: the change since the first month, unsigned, then how carried months show. */
export function debtsSummary(debts: DebtsOverTime, currentMonth: string): string {
  const { first, change } = debts;
  if (!first) {
    return "";
  }
  const lead =
    change === null
      ? "What you owe by kind, month by month."
      : `What you owe changed by ${pounds(Math.abs(change))} since ${formatMonth(first.month)}.`;
  return [lead, ...carriedSentences(debts.months, currentMonth)].join(" ");
}

/** Web's `holdingsTotalLabel`: "What you own in November 2026:". */
export const holdingsTotalLabel = (month: string): string =>
  `What you own in ${formatMonth(month)}:`;

/** Web's `debtsTotalLabel`: "What you owe in November 2026:". */
export const debtsTotalLabel = (month: string): string => `What you owe in ${formatMonth(month)}:`;

/** A chart key's name for a screen reader: "What you own: chart key", as web's legend. */
export const chartKeyLabel = (total: string): string => `${total}: chart key`;

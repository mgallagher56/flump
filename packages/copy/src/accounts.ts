/**
 * The accounts list, account page and net worth history words, read by web's pages and the phone's
 * screens (E12 S6, plan section 9.9), so an edit here changes both. Words only one app shows say
 * "Web." or "Phone." on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks. A change reads the same
 * whichever way it went, a debt is an amount owed, and nothing grades the figure or the person
 * (advice policy R1). Every figure comes from the engine; these functions only format it.
 */
import { ACCOUNT_SUBTYPE_LABEL } from "@flump/finance-engine/account-form";
import { categorizeAccountType, jointShareLabel } from "@flump/finance-engine/accounts";
import type { NetWorthLeftOut, RecordedMonthComparison } from "@flump/finance-engine/accounts";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { HOME, leftOutSentence, spokenChange } from "./home.js";

export { formatSignedChange, spokenChange } from "./home.js";

/* The list (web's `AccountsGroupList` and `AccountsContainer`) */

export const ACCOUNTS = {
  /** The page title and the line under it. */
  pageTitle: "Your accounts",
  pageDescription: "Everything you own and owe, in one place.",
  /** The list's hero label: the same figure as Home's, under the person's choices. */
  heroLabel: "Net worth",
  seeHowItHasChanged: "See how it has changed",
  startCheckIn: "Start monthly check-in",
  /** Web: shown only while a slow connection fetches the Add account form, and when that fails. */
  openingForm: "Opening. This can take a moment on a slow connection.",
  formNotOpened: "We could not open this. Check your connection and try again.",
  ownTitle: "What you own",
  ownDescription: "Money and property you own, from your saved balances.",
  ownTotal: "Total you own",
  oweTitle: "What you owe",
  oweDescription: "Your debts, from your saved balances.",
  oweTotal: "Total you owe",
  notCountedTitle: "Not counted in net worth",
  notCountedDescription: "Accounts your net worth choices leave out.",
  childrenTitle: "Children's savings",
  childrenDescription: "Accounts marked as a child's money. They are not in your net worth.",
  childrenTotal: "Total children's savings",
  /** The note on an overdrawn account that cannot be overdrawn (`fable-decider`, 27 Nov 2026). */
  belowZeroToCheck: "This balance is below zero. Check the amount or the account type.",
  emptyTitle: "No accounts yet",
  /** With closed accounts only. */
  emptyOpenTitle: "No open accounts",
  emptyDescription: "Add a current account, savings or pension and your totals will appear here.",
  /** The page's add button, opening the app's add form (E12 S8). */
  addAccount: "Add account",
  loading: "Loading your accounts",
  seeIsaAllowance: "See your ISA allowance",
} as const;

/** The first ISA in a group, whose row links to the allowance; an ISA is told by its name. */
export const isaAllowanceRowId = (
  rows: ReadonlyArray<{ id: string; name: string; childMoney?: boolean }>,
): string | undefined => rows.find((row) => /\bisas?\b/i.test(row.name) && !row.childMoney)?.id;

/** The repayment facts said with a student loan. */
export const STUDENT_LOAN_FACTS =
  "Repayments come out of your pay as you earn, and any balance left at the end of the repayment term is written off.";

/** The footnote follows the person's choice; the facts stay. */
export const studentLoanFootnote = (counted: boolean, ukRules = true): string => {
  const choice = counted
    ? "Student loans are in this total and your net worth."
    : "Student loans are not in your net worth.";
  // The facts are the UK's repayment rules.
  return ukRules ? `${choice} ${STUDENT_LOAN_FACTS}` : choice;
};

/** Plain names for the stored types. */
export const TYPE_LABEL: Readonly<Record<string, string>> = {
  Current: "Current account",
  Saving: "Savings",
  Investment: "Investments",
  Pension: "Pension",
  Property: "Property",
  Owed: "Owed to you",
  Mortgage: "Mortgage",
  "Credit Card": "Credit card",
  Loan: "Loan",
  "Student Loan": "Student loan",
};

/** The subtype's label, else the type's, else the type as stored (an unknown type, section 4.9). */
export function typeLabel(row: { type: string; accountSubtype?: string | null }): string {
  const subtypeLabel = row.accountSubtype ? ACCOUNT_SUBTYPE_LABEL[row.accountSubtype] : undefined;
  return subtypeLabel || TYPE_LABEL[row.type] || row.type;
}

/** What a row's type line reads. `sharePercent` is the engine's `resolveAccountSharePercent`. */
export interface TypeLineInput {
  name: string;
  type: string;
  accountSubtype?: string | null;
  ownership?: string;
  sharePercent?: number;
}

/**
 * The type under the name, unless the name already says it ("Current account"),
 * then "Joint, 50%" for a joint account, joined with " · ". Null when there is nothing to say. An
 * unknown type shows as stored (section 4.9: the row keeps its name and balance).
 */
export function typeLine(row: TypeLineInput): string | null {
  const label = typeLabel(row);
  const baseType = label.trim().toLowerCase() === row.name.trim().toLowerCase() ? null : label;
  const jointLabel = jointShareLabel(row);
  if (baseType && jointLabel) {
    return `${baseType} · ${jointLabel}`;
  }
  return baseType || jointLabel;
}

/** The "Show data" drawer under a chart, which reads "Hide data" while open. */
export const SHOW_DATA = { show: "Show data", hide: "Hide data" } as const;

/* The account page (web's `AccountDetailContainer`, `AccountDetails`, `AccountDetailChart`) */

/** The closed balance history line (collapsible sections spec): "4 months recorded". */
export const historySummary = (months: number): string =>
  `${months} ${months === 1 ? "month" : "months"} recorded`;

export const ACCOUNT = {
  notSet: "Not set",
  balanceLabel: "Current balance",
  owedLabel: "Amount owed",
  notCounted: "Not counted in your net worth.",
  /** In place of `notCounted` for an account marked as a child's money. */
  childMoney: "This is a child's money, so it is not in your net worth.",
  /** After the type of a child's account, where a household's shared accounts are in one list. */
  childMoneyShared: "a child's money, not counted",
  historyTitle: "Balance history",
  /** For an account held alone. */
  historyDescription: "This account's balance each month, as recorded.",
  noHistoryTitle: "No balance history yet",
  noHistoryDescription: "Record this account's balance each month and its history shows here.",
  chartNotEnough: "The chart appears once this account has more monthly balances.",
  /** The dots on a chart with a missed month in it. */
  missedMonths: "Filled dots mark months with a recorded balance.",
  carriedEnd: "The open dot is this month's saved balance, not yet recorded.",
  /** The `ownerPageFor` link words; both pages are in the app since S11. */
  seeMortgage: "See your mortgage",
  seeDebts: "See your debts",
  notFound: "We cannot find that account.",
  backToAccounts: "Back to accounts",
  /** Web: the way back to the list the account was opened from. */
  backToSavings: "Back to savings",
  backToDebts: "Back to debts",
  backToPension: "Back to pension",
  /** The header while the account's name is not known. */
  titleFallback: "Account",
  loading: "Loading this account",
  savedBalance: "Saved balance",
  /** A month with no balance recorded, which holds the last one before it. */
  carriedForward: "Carried forward",
  calculated: "Calculated",
  confirmed: "Confirmed",
  /** A month typed by hand, in the "Show data" table and history's month list. */
  recorded: "Recorded",
} as const;

/**
 * The page that owns this account's detail. A mortgage's is the mortgage
 * page, a debt's or student loan's the debts page; null for anything else.
 */
export function ownerPageFor(type: string): "mortgage" | "debts" | null {
  const category = categorizeAccountType(type);
  if (category === "mortgages") {
    return "mortgage";
  }
  if (category === "debt" || category === "studentLoans") {
    return "debts";
  }
  return null;
}

/** "October 2026" for "2026-10". */
function monthLabel(month: string): string {
  return formatMonthYear(`${month}-01`, { month: "long" });
}

/** "October" for "2026-10". */
function monthName(month: string): string {
  const label = monthLabel(month);
  return label.split(" ")[0] ?? label;
}

const key = (month: number, year: number) => `${year}-${String(month).padStart(2, "0")}`;

/** Whole pounds, rounded by Intl: "£52,100", "-£6,400". */
export function pounds(value: number): string {
  return formatCurrency(value);
}

/** The figure's size only, for words that carry the direction ("Up £300"). */
const size = (value: number) => pounds(value).replace(/^-/, "");

/**
 * Dates the account hero's figure. "As of October" when it is not from
 * this month, "Calculated for November" for a calculated balance, nothing for a figure recorded
 * this month, and "No monthly balances recorded yet" with no history.
 */
export function balanceDateLine(
  current: { month: number; year: number },
  latest: { month: number; year: number; source?: string | null } | null,
): string | null {
  if (!latest) {
    return "No monthly balances recorded yet";
  }
  const name = monthName(key(latest.month, latest.year));
  const words = latest.year === current.year ? name : `${name} ${latest.year}`;
  if (latest.source === "calculated") {
    return `Calculated for ${words}`;
  }
  const isCurrent = latest.month === current.month && latest.year === current.year;
  return isCurrent ? null : `As of ${words}`;
}

/** The `sentences` under the account hero: a full stop between sentences; null with none. */
export function heroSentences(...parts: Array<string | null>): string | null {
  const said = parts.filter((part): part is string => Boolean(part));
  if (said.length === 0) {
    return null;
  }
  if (said.length === 1) {
    return said[0] ?? null;
  }
  return said.map((part) => (part.endsWith(".") ? part : `${part}.`)).join(" ");
}

/**
 * How a month's figure was given, beside it in the month list, as the
 * "Show data" table's Source column. A month typed by hand is "Recorded".
 */
export function accountMonthNote(point: {
  source?: string | null;
  carried?: true;
  filled?: true;
}): string {
  if (point.filled) {
    return ACCOUNT.carriedForward;
  }
  if (point.carried) {
    return ACCOUNT.savedBalance;
  }
  if (point.source === "calculated") {
    return ACCOUNT.calculated;
  }
  if (point.source === "confirmed") {
    return ACCOUNT.confirmed;
  }
  return ACCOUNT.recorded;
}

/**
 * Over the engine's `selectSeriesChange`: "Up £15,000 since May
 * 2026.", "Down £1,200 since May 2026." or "No change since May 2026.". Empty with no change.
 */
function changeSinceSentence(firstMonth: string | null, change: number | null): string {
  if (firstMonth === null || change === null) {
    return "";
  }
  const since = `since ${monthLabel(firstMonth)}.`;
  if (change === 0) {
    return `No change ${since}`;
  }
  return `${change > 0 ? "Up" : "Down"} ${size(change)} ${since}`;
}

/** The account chart's title, its figure's hidden name: "Residential mortgage balance history". */
export const accountChartTitle = (name: string): string => `${name || "Account"} balance history`;

/** The change since the first month, then the open dot at the end. */
export function accountChartSummary(
  firstMonth: string | null,
  change: number | null,
  endCarried: boolean,
  missedMonths = false,
): string {
  return [
    changeSinceSentence(firstMonth, change),
    missedMonths ? ACCOUNT.missedMonths : "",
    endCarried ? ACCOUNT.carriedEnd : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** "November 2026" for a series point. */
export const pointMonth = (point: { month: number; year: number }) =>
  monthLabel(key(point.month, point.year));

/* Net worth history (web's `SnapshotHistoryPage`, `snapshotModel`, `snapshotCopy`) */

export const HISTORY = {
  title: "Net worth history",
  /** The check-in button once this month's check-in is done. */
  seeCheckIn: "See this month's check-in",
  description: "Your net worth, recorded once a month.",
  heroLabel: "Net worth",
  noEarlierMonth: "No earlier month",
  noChangePrompt: "The change shows once you have two months recorded.",
  chartTitle: "Net worth over time",
  chartDescription: "Your net worth each month, from your recorded balances.",
  earlierCarried: "Filled dots mark recorded months.",
  endCarried: "The open dot is this month's saved balances, not yet recorded.",
  /** The same dot where the last month drawn is an earlier one (a past year on Your year). */
  endNoCheckIn: "The open dot is a month with no check-in.",
  emptyTitle: "No monthly balances yet",
  emptyWithAccounts:
    "Record this month's balances to start your history. You can add earlier months too.",
  /** While the monthly check-in is not open to the person. */
  emptyNoCheckIn: "Add balances for earlier months to start your history.",
  emptyNoAccounts:
    "Add your accounts first. Their balances then become your first month of history.",
  /** Phone. Opens the website until the app has the form. */
  addEarlierMonths: "Add earlier months on the website",
  /** Web. */
  webAddEarlierMonths: "Add earlier months",
  /**
   * Phone. No web equivalent (web adds earlier months on the page): shown
   * whatever the build's configuration, so the page says it even beside "Open the Flump website".
   */
  onWebsite: "Adding earlier months is on the Flump website for now.",
  /** The one drawer under the chart: the changes by account, then the longer views. */
  showDetails: "Show details",
  /** Phone. */
  hideDetails: "Hide details",
  /** Web's heading over the changes table. */
  changesTitle: "Changes by account",
  effectOnNetWorth: "Effect on net worth",
  owed: " (owed)",
  carriedForward: "Carried forward",
  recorded: "Recorded",
  loading: "Loading your net worth history",
} as const;

const MONTH_WORDS = ["no months", "one month", "two months"] as const;

/**
 * "You have one month of history. The chart appears after your third check-in.", or "after three
 * recorded months" while the check-in is not open to the person.
 */
export const fewMonthsPrompt = (recordedMonths: number, checkInOpen = true): string =>
  `You have ${MONTH_WORDS[recordedMonths] ?? `${recordedMonths} months`} of history. The chart appears after ${checkInOpen ? "your third check-in" : "three recorded months"}.`;

/** "September to October 2026", or across a year with both years. */
export const comparedMonthsText = (comparison: RecordedMonthComparison): string => {
  const { previousMonth: from, month: to } = comparison;
  return from.year === to.year
    ? `${from.name} to ${to.name} ${to.year}`
    : `${from.name} ${from.year} to ${to.name} ${to.year}`;
};

/** The change beside net worth: its size, since the arrow says which way it went. */
export const historyChange = (change: number) =>
  ({
    direction: change > 0 ? "up" : change < 0 ? "down" : "flat",
    text: pounds(change).replace(/^-/, ""),
    spoken: spokenChange(change),
  }) as const;

/** "Change from October to November", under it. The years only when they are not this one. */
export const changeMonths = (comparison: RecordedMonthComparison, currentMonth: string): string => {
  const { previousMonth: from, month: to } = comparison;
  const thisYear = Number(currentMonth.slice(0, 4));
  return from.year === thisYear && to.year === thisYear
    ? `Change from ${from.name} to ${to.name}`
    : `Change from ${comparedMonthsText(comparison)}`;
};

/** "November check-in not done yet", or once every account has a figure, that they are saved. */
export const notRecordedPrompt = (currentMonthName: string, balancesSaved = false): string =>
  balancesSaved
    ? `${currentMonthName} balances saved. Check-in not done`
    : `${currentMonthName} check-in not done yet`;

/** What net worth leaves out, or the missing home value in its place. */
export const basisSentence = (leftOut: ReadonlyArray<NetWorthLeftOut>): string =>
  leftOut.includes("homeValueMissing") ? HOME.homeValueMissing : leftOutSentence(leftOut);

/** One space between, a full stop added where one is missing. */
export const sentences = (...parts: ReadonlyArray<string>): string => {
  const kept = parts.filter(Boolean);
  return kept
    .map((p, i) => (i < kept.length - 1 && !(p.endsWith(".") || p.endsWith("?")) ? `${p}.` : p))
    .join(" ");
};

/** The change since the first month, then how months with no check-in show. */
export function historyChartSummary(
  firstMonth: string | null,
  change: number | null,
  earlierCarried: boolean,
  endCarried: boolean,
): string {
  return sentences(
    changeSinceSentence(firstMonth, change),
    earlierCarried ? HISTORY.earlierCarried : "",
    endCarried ? HISTORY.endCarried : "",
  );
}

/** The summary below three recorded months: "Net worth recorded for October 2026: £11,700." */
export const recordedForSentence = (month: string, netWorth: number): string =>
  `Net worth recorded for ${monthLabel(month)}: ${pounds(netWorth)}.`;

/** "November 2026" for "2026-11". */
export const formatMonth = monthLabel;

/** "Next check-in: 28 November 2026", from the date already in words. */
export const nextCheckInSentence = (date: string): string => `Next check-in: ${date}`;

/** "Next check-in: 28 November 2026", from the engine's "YYYY-MM-DD". */
export function nextCheckInLine(date: string): string {
  const day = Number(date.slice(8, 10));
  return nextCheckInSentence(`${day} ${monthLabel(date.slice(0, 7))}`);
}

/** The caption over the changes by account: "Change by account, September 2026 to October 2026". */
export const changeByAccountCaption = (previousMonth: string, month: string): string =>
  `Change by account, ${monthLabel(previousMonth)} to ${monthLabel(month)}`;

/** How this month's figure was given, when not typed. */
export function historySourceLabel(source: string | null | undefined): string | undefined {
  if (source === "calculated") {
    return "Calculated";
  }
  if (source === "confirmed") {
    return "Confirmed";
  }
  return undefined;
}

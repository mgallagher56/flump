import { formatMonth } from "./snapshotModel";
import type { MonthKey } from "./snapshotModel";

/**
 * Snapshot copy (E30). Changes are worded the same whether a figure went up or down (advice policy
 * R1): the sign is the only difference. No streaks, no "behind" or "overdue" wording, and nothing
 * that grades a balance (copy style guide 7b).
 */

const gbp = (fractionDigits: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits,
  });

/** "+£1,200", "−£300" (a true minus sign) or "£0". */
export function formatSignedChange(change: number): string {
  const rounded = Math.round(change);
  if (rounded === 0) {
    return "£0";
  }
  const body = gbp(0).format(Math.abs(rounded));
  return rounded > 0 ? `+${body}` : `−${body}`;
}

/** Screen-reader text for a change: "up £1,200", "down £300", "no change". */
export function spokenChange(change: number): string {
  const rounded = Math.round(change);
  if (rounded === 0) {
    return "no change";
  }
  return `${rounded > 0 ? "up" : "down"} ${gbp(0).format(Math.abs(rounded))}`;
}

export interface ToastCopy {
  title: string;
  description?: string;
}

export function savedToast(month: MonthKey, saved: number, skipped: number): ToastCopy {
  const label = formatMonth(month);
  if (skipped === 0) {
    return { title: `Balances saved for ${label}` };
  }
  return {
    title: `${saved} ${saved === 1 ? "balance" : "balances"} saved for ${label}`,
    description: "Accounts you left empty keep their earlier values. You can add them any time.",
  };
}

export const SAVE_ERROR_TOAST = {
  title: "We could not save your balances",
  description: "Nothing has changed. Try again.",
} as const;

/**
 * The line under an account in the list form. For an earlier month (`currentMonth` given and later
 * than `month`), an account with nothing in or before it says so for that month: it may well have
 * balances in later months, so "No balance recorded yet" would not be true.
 */
export function statusText(
  status: "connected" | "recorded" | "notUpdated" | "noHistory",
  month: MonthKey,
  lastRecordedMonth: MonthKey | null,
  currentMonth?: MonthKey,
): string {
  const earlierMonth = currentMonth !== undefined && month < currentMonth;
  switch (status) {
    case "connected":
      return "Connected: updates from your bank";
    case "recorded":
      return `Recorded for ${formatMonth(month)}`;
    case "notUpdated":
      return lastRecordedMonth
        ? `Not updated since ${formatMonth(lastRecordedMonth)}`
        : "No balance recorded yet";
    default:
      return earlierMonth
        ? `Nothing recorded for ${formatMonth(month)}`
        : "No balance recorded yet";
  }
}

/**
 * The account-by-account check-in (R2-5). The same words on a phone card and in the desktop
 * list. Nothing grades a balance or the person: "Updated", "No change" and "Calculated" are
 * statements of how a figure was given.
 */
export const CHECK_IN_COPY = {
  description: "Update each balance or keep it as it is. Each one saves as you go.",
  update: "Update",
  noChange: "No change",
  keep: "Keep this figure",
  calculated: "Calculated",
  change: "Change",
  back: "Back",
  next: "Next",
  saving: "Saving…",
  newBalance: "New balance",
  owedNow: "Amount owed now",
  stepError: "We could not save this balance. Nothing has changed. Try again.",
  tryAgain: "Try again",
  whatChanged: "What changed",
  netWorth: "Net worth",
  showAll: "Show all",
  done: "Done",
  changeBalance: "Change a balance",
  /** Every balance has a figure this month, but the check-in was not finished (slice 4, CH-3). */
  finish: "Finish check-in",
  empty: "Add an account first, then its balance appears here.",
} as const;

/**
 * The one-press keep (E38 S1, owner approved 20 November 2026): "Keep all 6 balances as they
 * are" when it covers every account, otherwise "Keep the other 4 balances as they are".
 */
export function keepRestLabel(count: number, all: boolean): string {
  const noun = count === 1 ? "balance" : "balances";
  return all
    ? `Keep all ${count} ${noun} as they are`
    : `Keep the other ${count} ${noun} as they are`;
}

/** Under the month picker when the chosen earlier month already has balances. */
export function monthHasBalancesText(month: MonthKey): string {
  return `${formatMonth(month)} already has balances. Saving replaces the ones shown.`;
}

/** Said once the keep is saved: "6 balances kept as they are. You can still change any of them." */
export function keptText(count: number): string {
  if (count === 1) {
    return "1 balance kept as it is. You can still change it.";
  }
  return `${count} balances kept as they are. You can still change any of them.`;
}

/** "£3,360", or "£3,412.50" when the figure has pence (a true minus when negative). */
export function checkInMoney(value: number): string {
  const pence = Math.round(Math.abs(value) * 100) % 100 !== 0;
  const body = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: pence ? 2 : 0,
    maximumFractionDigits: pence ? 2 : 0,
  }).format(Math.abs(value));
  return value < 0 ? `−${body}` : body;
}

/** A calculated figure is read in whole pounds: "£185,447". */
export function checkInWholePounds(value: number): string {
  return gbp(0).format(Math.round(value));
}

/** "3 of 8". */
export function checkInProgress(position: number, total: number): string {
  return `${position} of ${total}`;
}

/** The figure "No change" keeps: the saved current balance (D22), or no figure yet. */
export function lastFigureText(lastValue: number | null): string {
  if (lastValue === null) {
    return "No balance recorded yet";
  }
  return `Current balance: ${checkInMoney(lastValue)}`;
}

/** A done step: "Updated £3,400", "No change" or "Calculated £185,447". */
export function doneText(kind: "updated" | "noChange" | "calculated", value: number): string {
  if (kind === "noChange") {
    return CHECK_IN_COPY.noChange;
  }
  if (kind === "calculated") {
    return `${CHECK_IN_COPY.calculated} ${checkInWholePounds(value)}`;
  }
  return `Updated ${checkInMoney(value)}`;
}

/** A whole-pound total with a true minus sign when negative (copy guide 4.1): "−£4,200". */
export function checkInWholeTotal(value: number): string {
  const whole = Math.round(value);
  return whole < 0 ? `−${gbp(0).format(-whole)}` : gbp(0).format(whole);
}

/** One change in the summary: "£3,400 to £3,450", or the new figure alone with nothing before. */
export function checkInChangeText(previous: number | null, value: number): string {
  if (previous === null) {
    return checkInWholeTotal(value);
  }
  return `${checkInWholeTotal(previous)} to ${checkInWholeTotal(value)}`;
}

/**
 * The line under the net worth figure: "Up £1,250 on October 2026." The same sentence in both
 * directions (R1); null with nothing to compare.
 */
export function checkInNetWorthChange(change: number | null, since: MonthKey): string | null {
  if (change === null) {
    return null;
  }
  const rounded = Math.round(change);
  if (rounded === 0) {
    return `The same as ${formatMonth(since)}.`;
  }
  const direction = rounded > 0 ? "Up" : "Down";
  return `${direction} ${gbp(0).format(Math.abs(rounded))} on ${formatMonth(since)}.`;
}

type WarmSetupStepKey = "budget" | "accounts" | "savings" | "pension" | "mortgage" | "tax";

export type WarmConfirmationInput =
  | { kind: "checkInFinished"; month: MonthKey }
  | { kind: "setupStepFinished"; step: WarmSetupStepKey }
  | { kind: "setupComplete" }
  | { kind: "firstAccountAdded" };

const WARM_SETUP_STEP_CONFIRMATIONS: Readonly<Record<WarmSetupStepKey, string>> = {
  budget: "Budget added.",
  accounts: "Accounts added.",
  savings: "Savings rates added.",
  pension: "Pension details added.",
  mortgage: "Mortgage details added.",
  tax: "Self Assessment details added.",
};

function monthNameOnly(month: MonthKey): string {
  const formatted = formatMonth(month);
  const space = formatted.indexOf(" ");
  return space > 0 ? formatted.slice(0, space) : formatted;
}

/**
 * E35 Set 1 warm confirmations (copy guide 2.5): plain, factual acknowledgements of a finished
 * action in Flump, identical whichever way a figure moved and for every starting point (N1 to N5).
 */
export function formatWarmConfirmation(input: WarmConfirmationInput): string {
  switch (input.kind) {
    case "checkInFinished":
      // Celebrate the action, never the amount: the summary states the change in its own block.
      return `${monthNameOnly(input.month)} is checked in.`;
    case "setupStepFinished":
      return WARM_SETUP_STEP_CONFIRMATIONS[input.step];
    case "setupComplete":
      // Under the "Setup finished" heading, so it does not say it again (P27).
      return "Everything on your dashboard now uses your own figures.";
    case "firstAccountAdded":
      return "Your first account is in.";
  }
}

export interface MonthInBrief {
  heading: string;
  facts: Array<string>;
}

/**
 * E35 Set 3 ("Month in brief", N4): three plain facts after a check-in, using identical neutral
 * wording whichever way figures moved.
 */
export function formatMonthInBrief(
  month: MonthKey,
  summary: {
    change: number | null;
    debtsChange?: number | null;
    accountsAdded?: number;
    changed: ReadonlyArray<unknown>;
  },
): MonthInBrief | null {
  const facts: Array<string> = [];
  if (summary.change !== null) {
    facts.push(`Net worth changed by ${formatSignedChange(summary.change)}.`);
  }
  if (summary.debtsChange !== null && summary.debtsChange !== undefined) {
    facts.push(`Debts changed by ${formatSignedChange(summary.debtsChange)}.`);
  }
  const added = summary.accountsAdded ?? 0;
  if (added === 1) {
    facts.push("One account added.");
  } else if (added > 1) {
    facts.push(`${added} accounts added.`);
  } else if (summary.changed.length > 0) {
    const n = summary.changed.length;
    facts.push(`${n} ${n === 1 ? "account" : "accounts"} updated.`);
  } else if (facts.length > 0) {
    facts.push("No accounts added.");
  }
  if (facts.length === 0) {
    return null;
  }
  return {
    heading: `${monthNameOnly(month)} in brief`,
    facts,
  };
}

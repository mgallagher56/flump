import { formatCurrency, formatMonthYear } from "@flump/format";

const monthLabel = (month: string) => formatMonthYear(`${month}-01`, { month: "long" });

/** "Add an earlier month", from net worth history on web and the phone. */
export const EARLIER_MONTHS = {
  title: "Add an earlier month",
  description:
    "Choose a month and enter the balances you had then. Leave any account empty to skip it.",
  monthToRecord: "Month to record",
  month: "Month",
  year: "Year",
  outsideNetWorth: "Not counted in net worth",
  notSet: "Not set",
  noAccounts: "Add an account first, then its balance appears here.",
  nothingEntered: "Enter at least one balance to save.",
  save: "Save balances",
  cancel: "Cancel",
  done: "Done",
} as const;

/** Names the list of accounts by its month. */
export const balancesForMonth = (month: string): string => `Balances for ${monthLabel(month)}`;

/** An account's field, as a screen reader says it. */
export const earlierMonthField = (name: string, owed: boolean): string =>
  `${name}: ${owed ? "amount owed" : "balance"}`;

/** Under the month picker when the chosen earlier month already has balances. */
export const monthHasBalancesText = (month: string): string =>
  `${monthLabel(month)} already has balances. Saving replaces the ones shown.`;

/** How many balances the next save holds. */
export const readyToSaveText = (ready: number, total: number): string =>
  `${ready} of ${total} balances ready to save.${ready === total ? "" : " Empty ones are left as they are."}`;

const pounds = (value: number) => formatCurrency(value, undefined, { fractionDigits: 2 });

/** Phone. Under a figure typed over one that changed somewhere else since. */
export const savedNowText = (value: number): string => `Saved now: ${pounds(value)}`;

/** The line under an account; `currentMonth` is given for an earlier month's form. */
export function statusText(
  status: "connected" | "recorded" | "notUpdated" | "noHistory",
  month: string,
  lastRecordedMonth: string | null,
  currentMonth?: string,
): string {
  switch (status) {
    case "connected":
      return "Connected: updates from your bank";
    case "recorded":
      return `Recorded for ${monthLabel(month)}`;
    case "notUpdated":
      return lastRecordedMonth
        ? `Not updated since ${monthLabel(lastRecordedMonth)}`
        : "No balance recorded yet";
    default:
      return currentMonth !== undefined && month < currentMonth
        ? `Nothing recorded for ${monthLabel(month)}`
        : "No balance recorded yet";
  }
}

/** An earlier month's figure, beside the empty field of a month that has none; a number is pounds. */
export const nothingRecordedText = (
  month: string,
  earlierValue: string | number,
  earlierMonth: string,
): string =>
  `Nothing recorded for ${monthLabel(month)}. It was ${typeof earlierValue === "number" ? pounds(earlierValue) : earlierValue} in ${monthLabel(earlierMonth)}`;

/** After a save, when the form moves on to the next month. */
export const savedMonthText = (saved: string, shown: string): string =>
  `Balances saved for ${monthLabel(saved)}.${saved === shown ? "" : ` Now showing ${monthLabel(shown)}.`}`;

/** Said once the balances are saved. */
export function savedBalances(
  month: string,
  saved: number,
  skipped: number,
): { title: string; description?: string } {
  if (skipped === 0) {
    return { title: `Balances saved for ${monthLabel(month)}` };
  }
  return {
    title: `${saved} ${saved === 1 ? "balance" : "balances"} saved for ${monthLabel(month)}`,
    description: "Accounts you left empty are unchanged. You can add them any time.",
  };
}

/** Said when the save was refused, so nothing was written. */
export const BALANCES_NOT_SAVED = {
  title: "We could not save your balances",
  description: "Nothing has changed. Try again.",
} as const;

/** A month that closed to typing since the page loaded: an account closed, or its bank took over. */
export const MONTH_REFUSED = {
  title: "We did not save these balances",
  description:
    "An account has changed since you opened this page. The latest version is now loaded. Check it and save again.",
} as const;

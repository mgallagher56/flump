/**
 * Clear view's words, on web and phone: a person's main figures as plain lists on one page (Marc,
 * 25 Dec 2026). The figures come from the engine's `selectClearViewFromRows`; these functions only
 * put them into words.
 *
 * The normal app is "Full view". A button never says "Clear view" on its own, because that can be
 * read as emptying the page: it is always "Switch to Clear view".
 */
import type { ClearView, ClearViewRow } from "@flump/finance-engine/clear-view";
import { breathingRoomValue } from "@flump/finance-engine/clear-view";
import { formatCurrency } from "@flump/format";

export const CLEAR_VIEW = {
  title: "Your money",
  /** Web. Beside the figures' date. */
  toFullView: "Switch to Full view",
  switchFailed: "We could not switch the view. Check your connection and try again.",
  settings: "Settings",
  /** Web. The browser's print window saves a PDF too. */
  print: "Print or save as PDF",
  startCheckIn: "Start monthly check-in",
  continueCheckIn: "Continue check-in",
  loading: "Loading your figures",
  figuresLabel: "Main figures",
  netWorth: "Net worth",
  netWorthHint: "What you own minus what you owe",
  leftOver: "Left over each month",
  short: "Short each month",
  monthHint: "Money in minus money out",
  spendingMissing: "Add your spending to see what is left over.",
  breathingRoom: "Breathing room",
  breathingRoomHint: "How long your savings would cover your essential spending",
  notSet: "Not set",
  total: "Total",
  notCounted: "Not counted in your net worth",
  homeValueMissing: "A mortgaged property is not counted until you add its value.",
  othersTitle: "Other totals",
  savings: "Savings and investments",
  pensions: "Pensions",
  estimatedTax: "Estimated tax bill",
} as const;

/** Settings, General: where the view is chosen. */
export const VIEW_CHOICE = {
  title: "How Flump looks",
  legend: "Choose a view",
  full: "Full view",
  fullHint: "You see every page, with charts, calculators and planning.",
  clear: "Clear view",
  clearHint: "Your main figures as plain lists on one page.",
  note: "Switching changes only what you see. Your figures stay the same, and you can switch back at any time.",
  /** Shown once Clear view is saved, as the way to it. */
  open: "Go to your figures",
} as const;

/** The four lists, in page order: each one's heading, what it says when empty, and its link. */
export const CLEAR_VIEW_LISTS = {
  own: { title: "What you own", empty: "No accounts added yet.", update: "Update what you own" },
  owe: { title: "What you owe", empty: "Nothing owed is saved.", update: "Update what you owe" },
  moneyIn: {
    title: "Money in each month",
    empty: "No income added yet.",
    update: "Update money in each month",
  },
  moneyOut: {
    title: "Money out each month",
    empty: "No spending added yet.",
    update: "Update money out each month",
  },
} as const;

export type ClearViewListKey = keyof typeof CLEAR_VIEW_LISTS;
export const CLEAR_VIEW_LIST_KEYS = ["own", "owe", "moneyIn", "moneyOut"] as const;

/** The word shown on each list's link. Its spoken name is the list's own `update`. */
export const UPDATE = "Update";

/** "Your figures on 25 December 2026". */
export const figuresOn = (date: string): string => `Your figures on ${date}`;

/** The line's name. An account holding less than nothing says so, as it sits among the debts. */
export const rowName = (row: ClearViewRow): string =>
  row.belowZero ? `${row.name} (below zero)` : row.name;

/** "Your 50% share", or null when all of it is the person's. */
export const shareLine = (row: ClearViewRow): string | null =>
  row.sharePercent === null ? null : `Your ${row.sharePercent}% share`;

/** An amount, or "Not set": an unknown figure is never shown as £0. */
export const amountText = (amount: number | null): string =>
  amount === null ? CLEAR_VIEW.notSet : formatCurrency(amount);

export interface MainFigure {
  key: "netWorth" | "month" | "breathingRoom";
  label: string;
  value: string;
  /** False for words such as "Not set", which are not hidden with the person's amounts. */
  isAmount: boolean;
  hint: string;
}

function monthFigure({ month }: ClearView): MainFigure {
  const unset = { key: "month", label: CLEAR_VIEW.leftOver, value: CLEAR_VIEW.notSet } as const;
  switch (month.kind) {
    case "leftOver":
    case "short":
      return {
        key: "month",
        label: CLEAR_VIEW[month.kind],
        value: formatCurrency(month.figure),
        isAmount: true,
        hint: month.leavesOut ?? CLEAR_VIEW.monthHint,
      };
    case "incomeOnly":
      return { ...unset, isAmount: false, hint: CLEAR_VIEW.spendingMissing };
    case "refused":
      return { ...unset, isAmount: false, hint: month.notice };
    case "unset":
      return { ...unset, isAmount: false, hint: CLEAR_VIEW.monthHint };
  }
}

/** The three figures at the top of the page, in order. */
export function mainFigures(view: ClearView): Array<MainFigure> {
  return [
    {
      key: "netWorth",
      label: CLEAR_VIEW.netWorth,
      value: amountText(view.netWorth),
      isAmount: view.netWorth !== null,
      hint: view.homeValueMissing ? CLEAR_VIEW.homeValueMissing : CLEAR_VIEW.netWorthHint,
    },
    monthFigure(view),
    {
      key: "breathingRoom",
      label: CLEAR_VIEW.breathingRoom,
      value: breathingRoomValue(view.breathingRoomMonths),
      isAmount: view.breathingRoomMonths !== null,
      hint: CLEAR_VIEW.breathingRoomHint,
    },
  ];
}

export interface OtherTotal {
  key: "savings" | "pensions" | "estimatedTax";
  label: string;
  amount: number;
  hint: string | null;
}

/** The totals of the other areas the person uses. Empty when there are none to show. */
export function otherTotals({ others, estimatedTaxNotes }: ClearView): Array<OtherTotal> {
  return (["savings", "pensions", "estimatedTax"] as const).flatMap((key) => {
    const amount = others[key];
    if (amount === null) {
      return [];
    }
    const notes = key === "estimatedTax" ? estimatedTaxNotes.join(" ") : "";
    return [{ key, label: CLEAR_VIEW[key], amount, hint: notes || null }];
  });
}

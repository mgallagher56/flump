/** "Your pay over time" on the Income page, and the question after a change of pay. Web and phone. */
import type {
  EarlierPayStep,
  PayHistoryLine,
  PayHistoryPage,
  PayHistoryRow,
  PayKind,
  PayMonthProblem,
  SavedPay,
} from "@flump/finance-engine/pay";
import { formatCurrency } from "@flump/format";
import { FITTED_SCALE, longMonth, shortMonth } from "./homeLines.js";

export const PAY_HISTORY = {
  title: "Your pay over time",
  add: "Add earlier pay",
  show: "Show and edit each change",
  hide: "Hide each change",
  loadFailed: "We could not load your pay over time.",
  tryAgain: "Try again",
  loading: "Loading your pay over time",
  scale: FITTED_SCALE,
  /** Phone: the change has not reached Flump yet. */
  waiting: "Your new pay shows here once it is saved to Flump.",
  needsConnection: "You need an internet connection to see your pay over time.",
  edit: "Edit",
  noMonth: "Month not added",
  now: "Now",
} as const;

export const PAY_KIND_OPTIONS = [
  { value: "salary", label: "Yearly salary" },
  { value: "hourly", label: "Hourly rate" },
  { value: "take_home", label: "Monthly take-home pay" },
] as const satisfies ReadonlyArray<{ value: PayKind; label: string }>;

/** Under the section's title: what its amounts are. */
export const PAY_HISTORY_UNIT: Record<PayKind, string> = {
  salary: "Pay before tax, a year",
  hourly: "Pay before tax, an hour",
  take_home: "Take-home pay, a month",
};

const PER: Record<PayKind, string> = { salary: "a year", hourly: "an hour", take_home: "a month" };

/** Whole pounds, and pence on an hourly rate that has them. */
export const payAmount = ({ kind, amount }: SavedPay): string =>
  kind === "hourly" && !Number.isInteger(amount)
    ? formatCurrency(amount, undefined, { fractionDigits: 2 })
    : formatCurrency(Math.round(amount));

/** "£38,400 a year". */
export const payWithUnit = (pay: SavedPay): string => `${payAmount(pay)} ${PER[pay.kind]}`;

export interface PayHistoryWords {
  /** "£38,400 a year since April 2026". */
  title: string;
  /** "Up from £36,000." Null when nothing came before. */
  change: string | null;
  /** What to add to see a line. Null beside one. */
  prompt: string | null;
}

function changeWords({ pay, before, change }: NonNullable<PayHistoryPage["now"]>): string | null {
  if (!before || payWithUnit(before) === payWithUnit(pay)) {
    return null;
  }
  return change === null
    ? `Before that, ${payWithUnit(before)}.`
    : `${change < 0 ? "Down" : "Up"} from ${payAmount(before)}.`;
}

function promptWords({ rows, line, monthNeeded, now }: PayHistoryPage): string | null {
  if (line || !now) {
    return null;
  }
  if (monthNeeded && !monthNeeded.current) {
    return `Add the month your ${payWithUnit(monthNeeded)} began to see both on a line.`;
  }
  return rows.length > 1
    ? "Add another change to see a line."
    : "Add earlier pay to see how it has changed. Each change you save from now on is kept here.";
}

export function payHistoryWords(page: PayHistoryPage): PayHistoryWords {
  const { now } = page;
  if (!now) {
    return { title: "No pay saved now", change: null, prompt: null };
  }
  return {
    title: `${payWithUnit(now.pay)}${now.since ? ` since ${longMonth(now.since)}` : ""}`,
    change: changeWords(now),
    prompt: promptWords(page),
  };
}

/** The line in words, for a screen reader. */
export function payLineSummary({ kind, steps }: PayHistoryLine): string {
  return steps
    .map(({ month, amount }) => `${payWithUnit({ kind, amount })} from ${longMonth(month)}`)
    .join(", ");
}

/** Room a year's label needs from its neighbours, as a share of the plot: on a phone, and wide. */
const YEAR_ROOM = { narrow: 0.17, wide: 0.08 };
const START_ROOM = { narrow: 0.3, wide: 0.13 };
const END_ROOM = { narrow: 0.17, wide: 0.08 };

export interface PayLineYear {
  text: string;
  x: number;
  /** Too close to its neighbour on a phone. */
  wideOnly: boolean;
}

function thinned(years: PayHistoryLine["years"], size: "narrow" | "wide"): ReadonlySet<string> {
  const kept = new Set<string>();
  let last = Number.NEGATIVE_INFINITY;
  for (const { year, x } of years) {
    if (x >= START_ROOM[size] && 1 - x >= END_ROOM[size] && x - last >= YEAR_ROOM[size]) {
      kept.add(year);
      last = x;
    }
  }
  return kept;
}

/** The months and years under the plot: the first month, the Januaries with room, and now. */
export function payLineYears(line: PayHistoryLine): Array<PayLineYear> {
  const wide = thinned(line.years, "wide");
  const shown = line.years.filter(({ year }) => wide.has(year));
  const narrow = thinned(shown, "narrow");
  return [
    { text: shortMonth(line.steps[0]?.month ?? ""), x: 0, wideOnly: false },
    ...shown.map(({ year, x }) => ({ text: year, x, wideOnly: !narrow.has(year) })),
    { text: PAY_HISTORY.now, x: 1, wideOnly: false },
  ];
}

export interface PayLineAmount {
  text: string;
  x: number;
  y: number;
  /** The side of the line its step leaves free. */
  side: "above" | "below";
  anchor: "start" | "end";
  now: boolean;
}

/** The first amount and the one paid now. The rest are in the list under the plot. */
export function payLineAmounts({ kind, steps }: PayHistoryLine): Array<PayLineAmount> {
  const first = steps[0];
  const second = steps[1];
  const last = steps.at(-1);
  const beforeLast = steps.at(-2);
  if (!first || !second || !last || !beforeLast) {
    return [];
  }
  return [
    {
      text: payAmount({ kind, amount: first.amount }),
      x: 0,
      y: first.y,
      side: second.amount > first.amount ? "below" : "above",
      anchor: "start",
      now: false,
    },
    {
      text: payAmount({ kind, amount: last.amount }),
      x: 1,
      y: last.y,
      side: last.amount > beforeLast.amount ? "above" : "below",
      anchor: "end",
      now: true,
    },
  ];
}

/** "From Apr 2026", or for a row with no month "Before Apr 2026". */
export function payRowLabel({ startMonth, until }: PayHistoryRow): string {
  if (startMonth) {
    return `From ${shortMonth(startMonth)}`;
  }
  return until ? `Before ${shortMonth(until)}` : PAY_HISTORY.noMonth;
}

export const PAY_HISTORY_FORM = {
  editTitle: "Change this pay",
  monthTitle: "When this pay began",
  kind: "Paid by",
  amount: {
    salary: "Pay before tax, a year",
    hourly: "Pay before tax, an hour",
    take_home: "Take-home pay, a month",
  } satisfies Record<PayKind, string>,
  paidFrom: "Paid from",
  chooseMonth: "Choose a month",
  currentNote: "To change the amount, change your pay details.",
  amountMissing: "Enter what you were paid.",
  amountTooHigh: "Enter a lower amount.",
  save: "Save",
  cancel: "Cancel",
  remove: "Remove",
  saved: "Pay saved.",
  removed: "Pay removed.",
  saveFailed: "We could not save that. Nothing has changed. Try again.",
  halfSaved: "The month is saved, but your earlier pay is not. Try again.",
  removeFailed: "We could not remove that. Nothing has changed. Try again.",
  changedElsewhere: "This was changed somewhere else. The latest version is now shown.",
} as const;

/** "£41,000 a year, from Apr 2024". */
const payAndMonth = (row: PayHistoryRow): string => {
  const label = payRowLabel(row);
  return `${payWithUnit(row)}, ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
};

export const editPayLabel = (row: PayHistoryRow): string => `Edit ${payAndMonth(row)}`;

/** "When your £38,400 a year began": asked first when that month is not known. */
export const monthNeededLabel = (step: EarlierPayStep): string =>
  `When your ${payWithUnit(step)} began`;

export const removePayMessage = (row: PayHistoryRow): string =>
  `${payAndMonth(row)}, will be removed from your pay history.`;

export const REMOVE_PAY = { title: "Remove this pay?", confirm: "Remove pay" } as const;

export const PAY_MONTH_PROBLEMS: Record<PayMonthProblem, string> = {
  missing: "Choose a month.",
  future: "Choose this month or an earlier one.",
  taken: "You already have pay saved from this month. Choose another.",
  afterNow: "Choose a month before the pay you have now began.",
  beforeEarlier: "Choose a month after your earlier pay began.",
};

/** Asked once a change of pay is saved (web), or before it is (phone). */
export const PAID_FROM = {
  title: "When did this pay start?",
  mistake: "I was fixing a mistake",
  mistakeHint: "Your pay history will not show it as a change.",
  saveMonth: "Save month",
  monthSaved: "Month saved.",
  putRight: "Put right. Your pay history does not show it as a change.",
} as const;

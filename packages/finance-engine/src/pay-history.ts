/** What an amount of pay is an amount of: a year's salary, an hour's rate or a month's take-home. */
export type PayKind = "salary" | "hourly" | "take_home";

export interface SavedPay {
  kind: PayKind;
  amount: number;
}

/** A saved change of pay, as the API sends it. */
export interface SavedPayChange extends SavedPay {
  id: string;
  /** "YYYY-MM", or null when nobody has said when it began. */
  startMonth?: string | null;
  /** The pay the profile holds now. */
  current: boolean;
  createdAt: string;
  updatedAt: string;
}

/** The profile's answers that say what a person is paid. */
export interface PayAnswers {
  payBasis?: string | null;
  hourlyRate?: number | null;
  annualSalary?: number | null;
  monthlyTakeHome?: number | null;
}

const payIn = (kind: PayKind, value: number | null | undefined): SavedPay | null => {
  const amount = Math.round(Number(value ?? 0) * 100) / 100;
  return amount > 0 ? { kind, amount } : null;
};

/**
 * The pay a profile holds: the rate for hourly pay, since its salary also moves with the hours
 * logged, else the salary, else the typed take-home. Outside the UK only the typed take-home
 * counts, as on every page there, although a salary saved before a move stays on the profile.
 */
export function heldPay(profile: PayAnswers, ukRules: boolean): SavedPay | null {
  const takeHome = payIn("take_home", profile.monthlyTakeHome);
  if (!ukRules) {
    return takeHome;
  }
  return profile.payBasis === "hourly"
    ? payIn("hourly", profile.hourlyRate)
    : (payIn("salary", profile.annualSalary) ?? takeHome);
}

export const samePay = (a: SavedPay | null, b: SavedPay | null): boolean =>
  a === null || b === null ? a === b : a.kind === b.kind && a.amount === b.amount;

/** One saved pay, newest first on the page. */
export interface PayHistoryRow extends SavedPayChange {
  /** The pay before it. */
  before: SavedPay | null;
  /** How much more than the pay before (less than 0: less), or null when that was another kind. */
  change: number | null;
  /** The month the pay after it began: all that is known of when a row with no month was paid. */
  until: string | null;
}

/** One stretch of the same pay. `x` runs from 0 (the first month) to 1 (now), `y` from 0 to 1. */
export interface PayLineStep {
  month: string;
  amount: number;
  x: number;
  y: number;
}

export interface PayHistoryLine {
  kind: PayKind;
  /** Oldest first; the last runs to now. */
  steps: Array<PayLineStep>;
  /** Each January between the first month and now. */
  years: Array<{ year: string; x: number }>;
  /** The bottom of the plot is £0. */
  fromZero: boolean;
}

/** Pay whose month has to be given before earlier pay can go in: which row, or none for pay saved before Flump kept a history. */
export interface EarlierPayStep extends SavedPay {
  id: string | null;
  updatedAt: string | null;
  current: boolean;
}

export interface PayHistoryPage {
  /** Newest first. */
  rows: Array<PayHistoryRow>;
  /** The pay held now with the month it began, when known. Null when no pay is saved. */
  now: {
    pay: SavedPay;
    since: string | null;
    before: SavedPay | null;
    change: number | null;
  } | null;
  line: PayHistoryLine | null;
  monthNeeded: EarlierPayStep | null;
}

const monthNumber = (month: string): number =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

const MIN_SPAN_SHARE = 0.25;

type PayChange = SavedPay & Pick<SavedPayChange, "startMonth" | "current">;

/** The newest rows of one kind with a month, oldest first: what a line can be drawn from. */
function datedOf(rows: ReadonlyArray<PayChange>): Array<SavedPay & { month: string }> {
  const kind = rows.at(-1)?.kind;
  const dated: Array<SavedPay & { month: string }> = [];
  for (const { kind: rowKind, amount, startMonth } of [...rows].reverse()) {
    if (rowKind !== kind || !startMonth) {
      break;
    }
    dated.unshift({ kind: rowKind, amount, month: startMonth });
  }
  return dated;
}

/** Whether `selectPayHistory` draws a line for these entries, oldest first. */
export const hasPayLine = (entries: ReadonlyArray<PayChange>): boolean =>
  entries.some((entry) => entry.current) && datedOf(entries).length > 1;

/**
 * The steps to draw, when there are two or more. The scale covers at least a quarter of the highest
 * pay, so a small rise looks small.
 */
function lineOf(rows: ReadonlyArray<SavedPayChange>, thisMonth: string): PayHistoryLine | null {
  const dated = datedOf(rows);
  const first = dated[0];
  if (!first || dated.length < 2) {
    return null;
  }
  const from = monthNumber(first.month);
  const length = Math.max(1, monthNumber(thisMonth) - from);
  const amounts = dated.map(({ amount }) => amount);
  const top = Math.max(...amounts);
  const lowest = Math.min(...amounts);
  const bottom = Math.max(0, lowest - Math.max(top - lowest, top * MIN_SPAN_SHARE));
  const years: PayHistoryLine["years"] = [];
  for (let year = Math.floor(from / 12) + 1; year * 12 < from + length; year += 1) {
    years.push({ year: String(year), x: (year * 12 - from) / length });
  }
  return {
    kind: first.kind,
    steps: dated.map(({ month, amount }) => ({
      month,
      amount,
      x: (monthNumber(month) - from) / length,
      y: (amount - bottom) / (top - bottom),
    })),
    years,
    fromZero: bottom === 0,
  };
}

/**
 * The pay history as the Income page shows it. `entries` come oldest first, as the API sends them;
 * `held` is the pay on the profile.
 */
export function selectPayHistory(
  entries: ReadonlyArray<SavedPayChange>,
  held: SavedPay | null,
  thisMonth: string,
): PayHistoryPage {
  const rows = entries.map((entry, i): PayHistoryRow => {
    const before = entries[i - 1] ?? null;
    return {
      ...entry,
      before: before && { kind: before.kind, amount: before.amount },
      change: before?.kind === entry.kind ? entry.amount - before.amount : null,
      until: entries[i + 1]?.startMonth ?? null,
    };
  });
  const current = rows.find((row) => row.current) ?? null;
  const undated = rows.find((row) => !row.startMonth) ?? null;
  return {
    rows: [...rows].reverse(),
    now: held && {
      pay: held,
      since: current?.startMonth ?? null,
      before: current?.before ?? null,
      change: current?.change ?? null,
    },
    line: hasPayLine(entries) ? lineOf(entries, thisMonth) : null,
    monthNeeded:
      held && !current
        ? { ...held, id: null, updatedAt: null, current: true }
        : undated && {
            kind: undated.kind,
            amount: undated.amount,
            id: undated.id,
            updatedAt: undated.updatedAt,
            current: undated.current,
          },
  };
}

/** Why a month cannot be saved for a row, or null when it can. The server keeps the same rules. */
export type PayMonthProblem = "missing" | "future" | "taken" | "afterNow" | "beforeEarlier";

type MonthRow = Pick<SavedPayChange, "id" | "startMonth" | "current">;

/** The row a month is asked for, among the rows as they are saved. `id` is null for a new one. */
export function payMonthProblem(
  month: string | null,
  {
    rows,
    id,
    current,
    thisMonth,
  }: {
    rows: ReadonlyArray<MonthRow>;
    id: string | null;
    current: boolean;
    thisMonth: string;
  },
): PayMonthProblem | null {
  if (month === null) {
    return "missing";
  }
  if (month > thisMonth) {
    return "future";
  }
  const others = rows.filter((row) => row.id !== id);
  if (others.some((row) => row.startMonth === month)) {
    return "taken";
  }
  if (current) {
    return others.some((row) => (row.startMonth ?? "") > month) ? "beforeEarlier" : null;
  }
  const now = others.find((row) => row.current)?.startMonth;
  return now && month > now ? "afterNow" : null;
}

/** The rows once the month that is needed first has been given, to check the next one against. */
export function withMonthGiven(
  rows: ReadonlyArray<MonthRow>,
  needed: Pick<EarlierPayStep, "id" | "current">,
  month: string | null,
): Array<MonthRow> {
  return needed.id === null
    ? [...rows, { id: "", startMonth: month, current: needed.current }]
    : rows.map((row) => (row.id === needed.id ? { ...row, startMonth: month } : row));
}

const EARLIEST_YEAR = 1950;

/** The years offered beside a month that has begun, newest first. */
export const pastMonthYears = (thisMonth: string): Array<string> => {
  const last = Number(thisMonth.slice(0, 4));
  return Array.from({ length: last - EARLIEST_YEAR + 1 }, (_, i) => String(last - i));
};

/** A month ("04") picked in the list: in the year chosen, else the last time it came round. */
export function pickPastMonth(month: string, value: string | null, thisMonth: string): string {
  const thisYear = Number(thisMonth.slice(0, 4));
  const year = value?.slice(0, 4) ?? String(month > thisMonth.slice(5) ? thisYear - 1 : thisYear);
  return `${year}-${month}`;
}

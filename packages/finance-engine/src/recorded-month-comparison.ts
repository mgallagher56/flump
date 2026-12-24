import type { FigureWorking } from "./figure-working.js";
import { netWorthLeftOutNote } from "./net-worth-basis.js";
import type { NetWorthLeftOut } from "./net-worth-basis.js";
import type { NetWorthPoint } from "./snapshots.js";

/**
 * The net worth change between the last two **recorded** months (owner ruling 4). The
 * change beside net worth is `selectNetWorthHistoryChange`.
 *
 * A month is recorded when at least one account has a saved row for it, which is
 * `NetWorthPoint.allCarried === false` from `selectNetWorthSeries`. A month with no rows is carried
 * forward (its figures are copied from earlier months) and is never one side of the comparison, so
 * a carried month never shows as a change of zero, and a gap is never hidden.
 *
 * Pure: the caller passes the current month ("YYYY-MM", Europe/London on the web), so the result
 * does not depend on the clock. Month names are en-GB, from `Intl`.
 */

/** One month, named for display. */
export interface ComparedMonth {
  /** "YYYY-MM". */
  key: string;
  /** The month alone, en-GB: "October". */
  name: string;
  year: number;
}

export interface RecordedMonthComparison {
  /** The later recorded month: the current month when it is recorded. */
  month: ComparedMonth;
  /** The recorded month before `month`. Carried months between the two are skipped. */
  previousMonth: ComparedMonth;
  netWorth: number;
  previousNetWorth: number;
  /** `netWorth` minus `previousNetWorth`, rounded to the penny, whether up or down. */
  netWorthChange: number;
  /** True when `previousMonth` is the calendar month immediately before `month`. */
  consecutive: boolean;
  /** Explained-figure working built from the same recorded-month comparison. */
  working: FigureWorking;
}

export interface RecordedMonthComparisonResult {
  currentMonth: ComparedMonth;
  /** The current month has at least one recorded balance (its check-in is finished, or every open account has a figure). */
  currentMonthRecorded: boolean;
  /** Months up to and including the current month with a recorded balance. */
  recordedMonths: number;
  /** Null with fewer than two recorded months: no change, and no invented comparison. */
  comparison: RecordedMonthComparison | null;
}

export type RecordedMonthPoint = Pick<NetWorthPoint, "month" | "netWorth" | "allCarried">;

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

let monthNameFormatter: Intl.DateTimeFormat | null = null;

function monthNameFormat(): Intl.DateTimeFormat {
  if (!monthNameFormatter) {
    monthNameFormatter = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
  }
  return monthNameFormatter;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function parse(key: string): { year: number; month: number } | null {
  const m = MONTH_RE.exec(key);
  return m ? { year: Number(m[1]), month: Number(m[2]) } : null;
}

function index(p: { year: number; month: number }): number {
  return p.year * 12 + (p.month - 1);
}

function named(key: string, p: { year: number; month: number }): ComparedMonth {
  return {
    key,
    name: monthNameFormat().format(new Date(Date.UTC(p.year, p.month - 1, 1))),
    year: p.year,
  };
}

/** The `gapNote` where the months between were passed over, not meant. */
export const SKIPPED_MONTHS_NOTE = "Months without a recorded check-in in between are skipped.";

/**
 * The change between two recorded months, with its working. `gapNote` is added to the working when
 * the two are not next to each other; a comparison meant to span months (a year) gives none.
 * `latestLabel` names the later side when it is not a recorded month.
 *
 * @throws RangeError when a month is not "YYYY-MM".
 */
export function compareRecordedMonths(
  previousPoint: Pick<RecordedMonthPoint, "month" | "netWorth">,
  latestPoint: Pick<RecordedMonthPoint, "month" | "netWorth">,
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
  gapNote: string | null = null,
  latestLabel?: string,
): RecordedMonthComparison {
  const latest = parse(latestPoint.month);
  const previous = parse(previousPoint.month);
  if (!latest || !previous) {
    throw new RangeError('months must be "YYYY-MM"');
  }
  const month = named(latestPoint.month, latest);
  const previousMonth = named(previousPoint.month, previous);
  const netWorth = latestPoint.netWorth;
  const previousNetWorth = previousPoint.netWorth;
  const netWorthChange = round2(netWorth - previousNetWorth) || 0;
  const consecutive = index(latest) - index(previous) === 1;
  const notes = [consecutive ? null : gapNote, netWorthLeftOutNote(leftOut)].filter(
    (n): n is string => n !== null,
  );
  return {
    month,
    previousMonth,
    netWorth,
    previousNetWorth,
    netWorthChange,
    consecutive,
    working: {
      kind: "sum",
      figureLabel: "net worth change",
      parts: [
        {
          labelKey: "latest",
          label: latestLabel ?? `in ${month.name} ${month.year}`,
          sign: "+",
          amount: netWorth,
        },
        // A month below zero is added back as the amount it was below zero: the same sum as
        // taking away a negative, written without a double minus.
        previousNetWorth < 0
          ? {
              labelKey: "previous",
              label: `below zero in ${previousMonth.name} ${previousMonth.year}`,
              sign: "+",
              amount: -previousNetWorth,
            }
          : {
              labelKey: "previous",
              label: `in ${previousMonth.name} ${previousMonth.year}`,
              sign: "-",
              amount: previousNetWorth,
            },
      ],
      total: netWorthChange,
      signDisplay: "always",
      notes: notes.length > 0 ? notes : undefined,
    },
  };
}

/** What was owned less what was owed in one month: the working of that month's net worth. */
export function monthNetWorthWorking(
  point: { netWorth: number; totalAssets: number; totalLiabilities: number },
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
): FigureWorking {
  const note = netWorthLeftOutNote(leftOut);
  return {
    kind: "sum",
    figureLabel: "net worth",
    parts: [
      { labelKey: "own", label: "what you own", sign: "+", amount: point.totalAssets },
      { labelKey: "owe", label: "what you owe", sign: "-", amount: point.totalLiabilities },
    ],
    total: point.netWorth,
    notes: note ? [note] : undefined,
  };
}

/**
 * The last two recorded months, and the change between them.
 *
 * - Only recorded months (`allCarried === false`) count; carried months are skipped.
 * - Months after `currentMonth` are ignored, and the input need not be sorted.
 * - The later side is the latest recorded month up to `currentMonth`, so when the current month is
 *   not recorded yet the change is between the two recorded months before it.
 * - With fewer than two recorded months `comparison` is null.
 *
 * @throws RangeError when `currentMonth` is not "YYYY-MM".
 */
export function selectRecordedMonthComparison(
  series: ReadonlyArray<RecordedMonthPoint>,
  currentMonth: string,
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
): RecordedMonthComparisonResult {
  const current = parse(currentMonth);
  if (!current) {
    throw new RangeError(`currentMonth must be "YYYY-MM", got "${currentMonth}"`);
  }
  const currentIdx = index(current);

  const recorded = series
    .flatMap((p) => {
      const parsed = parse(p.month);
      if (!parsed || p.allCarried || !Number.isFinite(p.netWorth)) {
        return [];
      }
      const idx = index(parsed);
      return idx <= currentIdx ? [{ point: p, parsed, idx }] : [];
    })
    .sort((a, b) => a.idx - b.idx);
  // One entry per month: a duplicate month keeps the last one given.
  const byMonth = new Map(recorded.map((r) => [r.idx, r]));
  const months = [...byMonth.values()];

  const latest = months.at(-1);
  const previous = months.at(-2);
  const currentMonthRecorded = latest?.idx === currentIdx;

  const comparison =
    latest && previous
      ? compareRecordedMonths(previous.point, latest.point, leftOut, SKIPPED_MONTHS_NOTE)
      : null;

  return {
    currentMonth: named(currentMonth, current),
    currentMonthRecorded,
    recordedMonths: months.length,
    comparison,
  };
}

import type { RecordedMonthPoint } from "./recorded-month-comparison.js";
import { snapshotMonthLabel } from "./snapshots.js";

/**
 * The Home hero's trend bars: net worth at the last few recorded months (and today's figure when
 * this month has no check-in yet), with the bar geometry worked out here so the web and mobile
 * components draw without any arithmetic on money.
 *
 * Two scale rules (G7, A3, Q4):
 * - Uncropped zero-line (`scale: "zero-line"`): every bar starts at a zero line and runs to its
 *   value on one linear scale from `min(0, ...values)` to `max(0, ...values)`. Used whenever any
 *   month shown is zero or below, and always available via `top` / `height` for mobile.
 * - Fitted (`scale: "fitted"`): when `fitted: true` and every month shown is strictly above zero,
 *   `fittedHeight` fits the range from a 30% floor (`TREND_FLOOR`) to 100%, or holds every bar
 *   level at 60% (`TREND_LEVEL_HEIGHT`) when the spread is under 0.5% of the largest month or
 *   under £100, or when only one month is shown.
 */

/** Most bars drawn: the last seven recorded months (the Midnight and Mint mock-up). */
export const NET_WORTH_TREND_MAX_BARS = 7;

/**
 * Fewest recorded months drawn in legacy mode (UX-GUIDELINES E7, the same as the History chart's
 * three): with one or two months there is no trend to show, so nothing is drawn.
 */
export const NET_WORTH_TREND_MIN_BARS = 3;

/** Lowest month's bar height as a share of the plot height in fitted mode (A3). */
export const TREND_FLOOR = 0.3;
/** Spread below this share of the largest month counts as level (A3). */
export const TREND_LEVEL_SHARE = 0.005;
/** Spread below this amount in pounds counts as level (A3). */
export const TREND_LEVEL_POUNDS = 100;
/** Bar height as a share of the plot height when months are level or one month is shown (A3). */
export const TREND_LEVEL_HEIGHT = 0.6;
/** Most quiet gap dots drawn for one run of missing months (Q6). */
export const TREND_MAX_GAP_DOTS = 3;

export type NetWorthTrendScale = "fitted" | "zero-line";

export interface NetWorthTrendNow {
  /** "YYYY-MM". */
  month: string;
  netWorth: number;
}

export interface NetWorthTrendOptions {
  maxBars?: number;
  /** Current month and today's net worth, appended as the latest bar when this month has no check-in. */
  now?: NetWorthTrendNow | null;
  /** Enables A3 fitted mode (allows 1+ recorded months and flat positive series). */
  fitted?: boolean;
}

export interface NetWorthTrendBar {
  /** "YYYY-MM". */
  month: string;
  netWorth: number;
  /** The latest bar shown: the last bar, drawn with emphasis. */
  latest: boolean;
  /**
   * The calendar months with no check-in between the bar before and this one ("YYYY-MM", first and
   * last, and how many). Null for the first bar, today's bar, and consecutive months.
   */
  missedBefore: { from: string; to: string; count: number } | null;
  /** Distance from the top of the plot to the bar's top edge, as a percentage of the uncropped plot height. */
  top: number;
  /** The bar's height as a percentage of the uncropped plot height. 0 for a month at exactly zero. */
  height: number;
  /**
   * The bar's height as a percentage of the plot height under A3/G7: fitted when every month shown
   * is above zero, otherwise equal to the uncropped `height`.
   */
  fittedHeight: number;
  /** True only for today's synthetic bar when this month has no check-in yet. */
  isToday: boolean;
}

export interface NetWorthTrend {
  /** Oldest first, at most `NET_WORTH_TREND_MAX_BARS`. */
  bars: Array<NetWorthTrendBar>;
  /** Distance from the top of the plot to the zero line, as a percentage of the uncropped plot height. */
  zeroLine: number;
  /** `"fitted"` when `fitted` is true and every month shown is strictly above zero; `"zero-line"` otherwise. */
  scale: NetWorthTrendScale;
  /** True when `scale` is `"fitted"` and the months shown fall within the level threshold. */
  level: boolean;
  /** Count of recorded check-ins included in `bars` (excludes today's bar). */
  recordedCount: number;
  /** Set when today's bar was appended for a month without a check-in yet; null otherwise. */
  today: NetWorthTrendNow | null;
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const round2 = (n: number): number => Math.round(n * 100) / 100;

function monthIndex(month: string): number | null {
  const m = MONTH_RE.exec(month);
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
}

function isLevelPositive(values: ReadonlyArray<number>): boolean {
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const threshold = Math.max(
    TREND_LEVEL_POUNDS,
    Math.abs(hi) * TREND_LEVEL_SHARE,
    Math.abs(lo) * TREND_LEVEL_SHARE,
  );
  return hi - lo < threshold;
}

/**
 * The trend bars for the last recorded months of a net worth series from `selectNetWorthSeries`
 * (or `selectSavedNetWorthSeries`, which applies the joint-share rule and the net worth choices).
 *
 * - Only recorded months (`allCarried === false`) are check-in bars; carried months are gaps,
 *   named in the next bar's `missedBefore`.
 * - The input need not be sorted; a duplicate month keeps the last one given, and a point with an
 *   invalid month or a non-finite net worth is skipped.
 * - Legacy call (`selectNetWorthTrend(series)` or `selectNetWorthTrend(series, maxBars)`): null
 *   with fewer than `NET_WORTH_TREND_MIN_BARS` recorded months or when every bar would be the same.
 * - Fitted call (`selectNetWorthTrend(series, { fitted: true, now })`): null only when no
 *   recorded months exist; appends today's bar when `now` is after the last check-in month.
 */
export function selectNetWorthTrend(
  series: ReadonlyArray<RecordedMonthPoint>,
  maxBarsOrOptions: number | NetWorthTrendOptions = NET_WORTH_TREND_MAX_BARS,
): NetWorthTrend | null {
  const options: NetWorthTrendOptions =
    typeof maxBarsOrOptions === "number" ? { maxBars: maxBarsOrOptions } : maxBarsOrOptions;
  const maxBars = options.maxBars ?? NET_WORTH_TREND_MAX_BARS;
  const fittedMode = Boolean(options.fitted);
  if (maxBars < 1) {
    return null;
  }

  const byMonth = new Map<number, RecordedMonthPoint>();
  for (const p of series) {
    const idx = monthIndex(p.month);
    if (idx === null || p.allCarried || !Number.isFinite(p.netWorth)) {
      continue;
    }
    byMonth.set(idx, p);
  }
  const sorted = [...byMonth.entries()].sort((a, b) => a[0] - b[0]);
  const lastEntry = sorted.at(-1);
  if (!lastEntry) {
    return null;
  }

  const now = options.now ?? null;
  const lastRecordedIdx = lastEntry[0];
  const today = (() => {
    if (!now || !Number.isFinite(now.netWorth)) {
      return null;
    }
    const idx = monthIndex(now.month);
    return idx !== null && idx > lastRecordedIdx
      ? { idx, month: now.month, netWorth: now.netWorth }
      : null;
  })();
  if (today && maxBars < 2) {
    return null;
  }

  const keptRecorded = sorted.slice(-(today ? maxBars - 1 : maxBars));
  if (!fittedMode && keptRecorded.length < NET_WORTH_TREND_MIN_BARS) {
    return null;
  }
  const points: Array<{ idx: number; month: string; netWorth: number; isToday: boolean }> =
    keptRecorded.map(([idx, p]) => ({
      idx,
      month: p.month,
      netWorth: p.netWorth,
      isToday: false,
    }));
  if (today) {
    points.push({
      idx: today.idx,
      month: today.month,
      netWorth: today.netWorth,
      isToday: true,
    });
  }

  const values = points.map((p) => p.netWorth);
  if (!fittedMode && values.every((v) => v === values[0])) {
    return null;
  }

  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const span = high - low;
  const percent = (amount: number) => (span === 0 ? 0 : round2((amount / span) * 100));

  const allPositive = values.every((v) => v > 0);
  const scale: NetWorthTrendScale = fittedMode && allPositive ? "fitted" : "zero-line";
  const level = scale === "fitted" && isLevelPositive(values);
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const fitPercent = (amount: number): number => {
    if (level) {
      return round2(TREND_LEVEL_HEIGHT * 100);
    }
    return round2((TREND_FLOOR + ((amount - lo) / (hi - lo)) * (1 - TREND_FLOOR)) * 100);
  };

  const bars = points.map((p, i): NetWorthTrendBar => {
    const previous = points[i - 1];
    const count = previous && !p.isToday ? p.idx - previous.idx - 1 : 0;
    const height = percent(Math.abs(p.netWorth));
    return {
      month: p.month,
      netWorth: p.netWorth,
      latest: i === points.length - 1,
      missedBefore:
        previous && count > 0
          ? { from: snapshotMonthLabel(previous.idx + 1), to: snapshotMonthLabel(p.idx - 1), count }
          : null,
      top: span === 0 ? 100 : p.netWorth >= 0 ? percent(high - p.netWorth) : percent(high),
      height,
      fittedHeight: scale === "fitted" ? fitPercent(p.netWorth) : height,
      isToday: p.isToday,
    };
  });

  return {
    bars,
    zeroLine: span === 0 ? 100 : percent(high),
    scale,
    level,
    recordedCount: keptRecorded.length,
    today: today ? { month: today.month, netWorth: today.netWorth } : null,
  };
}

/** "Today: £641,700" (G8, Q3): shared by web and mobile (M2) so today's bar reads the same. */
export const formatTrendTodayLine = (spokenAmount: string): string => `Today: ${spokenAmount}`;

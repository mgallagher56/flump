import { axisTickLabels } from "@flump/format";

/** A round step (1, 2, 2.5 or 5 times a power of ten) at least `raw` wide. */
export const niceStep = (raw: number): number => {
  if (!Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
};

/** A nice step in whole pounds, as ticks are: 2.5 would label uneven steps, so it goes up to 5. */
const wholePoundStep = (raw: number): number => {
  const step = Math.max(1, niceStep(raw));
  return Number.isInteger(step) ? step : 5;
};

export interface NearDataAxis {
  /** Domain for the y axis: a little below the lowest value and a little above the highest. */
  domain: [number, number];
  /** Round ticks inside the domain, 3 or 4 of them, so the last always sits inside the plot. */
  ticks: Array<number>;
}

/** The least pounds a flat series is widened by, so a few pence near £0 is drawn level too. */
const MIN_FLAT_WIDENING = 5;

/** Most y ticks (P10.4 at 375: more than four crowd a 160px plot). */
export const MAX_Y_TICKS = 4;

/**
 * A y axis that starts near the data (R2-8): ticks are round multiples of a nice step, and the
 * domain reaches a quarter step past the lowest and highest values. £96,000 to £405,000 reads
 * £100k to £400k on a domain of £75,000 to £425,000. Positive data never goes below £0.
 */
export const nearDataAxis = (values: ReadonlyArray<number>): NearDataAxis => {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) {
    return { domain: [0, 1], ticks: [0] };
  }
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (max - min < 1) {
    // A flat series, or a change of pence: widen it by a nice step either side (never below £0 for positive data).
    const step = Math.max(MIN_FLAT_WIDENING, niceStep(Math.abs(max) / 4));
    min = min >= 0 ? Math.max(0, min - step) : min - step;
    max += step;
  }
  const span = max - min;
  let fallback: NearDataAxis | null = null;
  for (const divisions of [4, 5, 6, 3]) {
    const step = wholePoundStep(span / divisions);
    const pad = step / 4;
    let lo = Math.floor(min / pad) * pad;
    const hi = Math.ceil(max / pad) * pad;
    if (min >= 0 && lo < 0) {
      lo = 0;
    }
    // Small positive data (a £9,000 pot rising to £206,000) would floor to £0: start a little
    // below the lowest value instead, on a fifth of the padding, so the axis stays near the data.
    if (lo === 0 && min > 0) {
      const grid = pad / 5;
      lo = Math.max(0, Math.floor((min - pad / 4) / grid) * grid);
    }
    const ticks: Array<number> = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step / 1e6; v += step) {
      ticks.push(Math.round(v));
    }
    const axis: NearDataAxis = { domain: [lo === 0 ? 0 : lo, hi], ticks };
    if (ticks.length >= 3 && ticks.length <= MAX_Y_TICKS) {
      return axis;
    }
    if (ticks.length >= 2 && ticks.length <= MAX_Y_TICKS) {
      if (!fallback || ticks.length > fallback.ticks.length) {
        fallback = axis;
      }
    }
  }
  return fallback ?? { domain: [min, max], ticks: [min, max] };
};

/** Most ticks on an axis from £0, counting £0. */
const MAX_ZERO_BASED_TICKS = 5;

/**
 * A y axis from £0: the chart stacks two filled areas, and an axis starting near the data would
 * make the growth look larger than it is.
 */
export interface ZeroBasedAxis {
  domain: [number, number];
  ticks: Array<number>;
}

export const zeroBasedAxis = (max: number): ZeroBasedAxis => {
  const top = Number.isFinite(max) && max > 0 ? max : 1;
  let step = wholePoundStep(top / 4);
  while (Math.ceil(top / step) + 1 > MAX_ZERO_BASED_TICKS) {
    step = wholePoundStep(step * 1.5);
  }
  const end = Math.ceil(top / step) * step;
  const ticks: Array<number> = [];
  for (let v = 0; v <= end + step / 1e6; v += step) {
    ticks.push(Math.round(v));
  }
  return { domain: [0, end], ticks };
};

export interface ChartTick {
  /** 0 is the bottom of the plot, 1 the top. */
  fraction: number;
  /** "£200k", or whole pounds where a short label would lose something. */
  label: string;
}

export interface ChartScale {
  /** One for each value, in the same order; 1 is the top of the plot. */
  fractions: Array<number>;
  /** Lowest first. */
  ticks: Array<ChartTick>;
}

const round4 = (n: number): number => Math.round(n * 10_000) / 10_000;

/** Each value's height and the ticks beside them, near the data or from £0, so the phone does no arithmetic on money. */
export function selectChartScale(
  values: ReadonlyArray<number>,
  { fromZero = false }: { fromZero?: boolean } = {},
): ChartScale {
  const finite = values.filter((v) => Number.isFinite(v));
  const { domain, ticks } = fromZero ? zeroBasedAxis(Math.max(0, ...finite)) : nearDataAxis(finite);
  const [low, high] = domain;
  const place = (v: number) => round4((v - low) / (high - low));
  const shown = finite.length === 0 ? [] : finite.every((v) => v === 0) ? [0] : ticks;
  const labels = axisTickLabels(shown);
  return {
    fractions: values.map((v) => (Number.isFinite(v) ? place(v) : 0.5)),
    ticks: shown.map((tick, i) => ({ fraction: place(tick), label: labels[i] ?? "" })),
  };
}

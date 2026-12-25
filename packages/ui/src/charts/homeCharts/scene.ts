/**
 * The drawing of a chart on Home as plain shapes, so web (SVG) and the phone (`react-native-svg`)
 * draw the same picture from one place. Positions are in CSS pixels or points at the width asked
 * for. Colours are roles: each app maps them to its own theme.
 */

export type SceneTone =
  | "series1"
  | "series2"
  | "series3"
  | "series4"
  | "series5"
  | "series6"
  | "series7"
  | "series8"
  /** `chart.other`. */
  | "other"
  /** What is left over: an empty slice with an edge. */
  | "leftOver"
  | "grid"
  | "baseline"
  /** The card behind the chart. */
  | "card"
  /** The faintest panel on the card. */
  | "subtle"
  | "text"
  | "muted";

interface SceneShape {
  fill?: SceneTone;
  /** How solid the fill is, from 0 to 1. A pale fill of one colour, never a second colour. */
  fade?: number;
  stroke?: SceneTone;
  strokeWidth?: number;
  /** Dots mean an estimate of the months ahead (UX C5). */
  dotted?: boolean;
}

export type SceneMark =
  | (SceneShape & { shape: "path"; d: string })
  | (SceneShape & {
      shape: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      radius?: number;
    })
  | (SceneShape & { shape: "circle"; cx: number; cy: number; r: number })
  | (SceneShape & { shape: "line"; x1: number; y1: number; x2: number; y2: number })
  | {
      shape: "text";
      text: string;
      x: number;
      /** The text's baseline. */
      y: number;
      anchor: "start" | "middle" | "end";
      tone: "text" | "muted" | "card";
      strong: boolean;
      size: number;
    };

type SceneLabel = Extract<SceneMark, { shape: "text" }>;

/** Where a pointer shows a row of the chart's own table. */
export interface SceneHit {
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The slice of a pie filling this box, in turns clockwise from the top. */
  slice?: { start: number; end: number };
}

/** The part of a drawing at a point, or null between them. */
export function sceneHitAt(
  { hits }: Pick<HomeChartScene, "hits">,
  x: number,
  y: number,
): SceneHit | null {
  const holds = (hit: SceneHit): boolean => {
    if (x < hit.x || x > hit.x + hit.width || y < hit.y || y > hit.y + hit.height) {
      return false;
    }
    if (!hit.slice) {
      return true;
    }
    const across = x - hit.x - hit.width / 2;
    const down = y - hit.y - hit.height / 2;
    const turn = (Math.atan2(across, -down) / (2 * Math.PI) + 1) % 1;
    return (
      Math.hypot(across, down) <= hit.width / 2 && turn >= hit.slice.start && turn < hit.slice.end
    );
  };
  return hits.find(holds) ?? null;
}

export interface SceneKey {
  label: string;
  tone: SceneTone;
  fade?: number;
  /** A ring for the earlier of two dates. */
  open?: boolean;
}

/** A line of the list beside or under a drawing. */
export interface SceneRow {
  label: string;
  detail: string;
  /** Null where the row needs no swatch. */
  tone: SceneTone | null;
}

export interface HomeChartScene {
  width: number;
  height: number;
  marks: Array<SceneMark>;
  hits: Array<SceneHit>;
  key: Array<SceneKey>;
  rows: Array<SceneRow>;
  /** The list sits beside the drawing, not under it. */
  beside: boolean;
  /** What marks the month under a pointer: a band behind bars, a thin line across lines (UX C12). */
  cursor: "band" | "line" | null;
}

export interface SceneRoom {
  /** The room for the chart, list included. */
  width: number;
  /** How much larger than usual the person's text is. */
  textScale: number;
}

const LABEL = 13;
/** The least gap between two labels on one line. */
const LABEL_CLEAR = 8;
const BIG_LABEL = 19;
/**
 * How wide each letter is as a share of its size, measured in Inter with figures of one width.
 * An average will not do: "Now" is a third wider than one, and was cut at the edge of a phone.
 */
const LETTER_WIDTHS: ReadonlyMap<string, number> = new Map(
  (
    [
      [0.25, "ijl’"],
      [0.3, " ',.:I"],
      [0.35, "/t"],
      [0.4, "()fr"],
      [0.5, "–"],
      [0.55, "ksxz"],
      [0.6, "EFJLabcdeghnopquvy"],
      [0.7, "AKVXY"],
      [0.75, "CDGHNOQU"],
      [0.85, "w…"],
      [0.9, "Mm"],
      [1, "%W"],
    ] as const
  ).flatMap(([width, letters]) => Array.from(letters).map((letter) => [letter, width] as const)),
);
/** A figure, a currency sign, and any letter the list lacks. */
const USUAL_LETTER = 0.65;
/** Strong text is up to this much wider. */
const STRONG = 1.05;
/** Slack for the phones' own typefaces, which differ a little from Inter. */
const TYPEFACE = 1.04;

export const labelSize = (scale: number): number => LABEL * scale;
export const bigLabelSize = (scale: number): number => BIG_LABEL * scale;

export const textWidth = (text: string, scale: number, strong = false, size = LABEL): number =>
  Array.from(text).reduce((sum, letter) => sum + (LETTER_WIDTHS.get(letter) ?? USUAL_LETTER), 0) *
  size *
  scale *
  TYPEFACE *
  (strong ? STRONG : 1);

/** The text cut to the room, with an ellipsis, or "" where not even a few letters fit. */
export function fitText(text: string, room: number, scale: number, strong = false): string {
  if (textWidth(text, scale, strong) <= room) {
    return text;
  }
  for (let letters = text.length - 1; letters >= 3; letters -= 1) {
    const cut = `${text.slice(0, letters).trimEnd()}…`;
    if (textWidth(cut, scale, strong) <= room) {
      return cut;
    }
  }
  return "";
}

export const emptyScene = (width: number, height: number): HomeChartScene => ({
  width,
  height,
  marks: [],
  hits: [],
  key: [],
  rows: [],
  beside: false,
  cursor: null,
});

interface LabelOptions {
  anchor?: "start" | "middle" | "end";
  strong?: boolean;
  tone?: "text" | "muted" | "card";
  big?: boolean;
}

export const label = (
  text: string,
  x: number,
  y: number,
  scale: number,
  { anchor = "start", strong = false, tone, big = false }: LabelOptions = {},
): SceneMark => ({
  shape: "text",
  text,
  x,
  y,
  anchor,
  tone: tone ?? (strong ? "text" : "muted"),
  strong,
  size: big ? bigLabelSize(scale) : labelSize(scale),
});

/** A bar with its far end rounded and its near end flat on the line it grows from. */
export function bar(
  x: number,
  from: number,
  width: number,
  to: number,
  fill: SceneTone,
  radius = 4,
): SceneMark {
  const height = Math.abs(from - to);
  const r = Math.min(radius, height, width / 2);
  const way = to < from ? 1 : -1;
  return {
    shape: "path",
    fill,
    d: `M${x} ${from}V${to + way * r}Q${x} ${to} ${x + r} ${to}H${x + width - r}Q${x + width} ${to} ${x + width} ${to + way * r}V${from}Z`,
  };
}

export interface Scale {
  low: number;
  high: number;
  ticks: Array<number>;
}

/** Round amounts from at or below the lowest to at or above the highest, always holding 0. */
export function roundScale(lowest: number, highest: number, steps = 3): Scale {
  const bottom = Math.min(0, lowest);
  const top = Math.max(0, highest);
  const rough = Math.max(1, top - bottom) / steps;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= rough) ?? 10) * unit;
  const low = Math.floor(bottom / step) * step;
  const high = Math.max(low + step, Math.ceil(top / step) * step);
  const count = Math.round((high - low) / step);
  return { low, high, ticks: Array.from({ length: count + 1 }, (_, i) => low + i * step) };
}

/** The box a label fills. */
export function labelBox({ text, x, y, anchor, size, strong }: SceneLabel) {
  const width = textWidth(text, 1, strong, size);
  const left = x - { start: 0, middle: width / 2, end: width }[anchor];
  return { text, left, right: left + width, top: y - size * 0.75, bottom: y + size * 0.1 };
}

/** A label hung from an edge must not fail on rounding. */
const ROUNDING = 0.5;

/** Whether every label is inside the drawing's width and clear of the others. */
export function holdsLabels({ marks, width }: HomeChartScene): boolean {
  const boxes = marks.flatMap((mark) => (mark.shape === "text" ? [labelBox(mark)] : []));
  return boxes.every(
    (a, i) =>
      a.left >= -ROUNDING &&
      a.right <= width + ROUNDING &&
      boxes
        .slice(i + 1)
        .every(
          (b) =>
            a.right <= b.left + ROUNDING ||
            b.right <= a.left + ROUNDING ||
            a.bottom <= b.top + ROUNDING ||
            b.bottom <= a.top + ROUNDING,
        ),
  );
}

/** Whether labels hung from the two ends of one line of text leave a gap between them. */
export const endsFit = (
  pairs: ReadonlyArray<readonly [string, string]>,
  width: number,
  scale: number,
  strong = true,
): boolean =>
  pairs.every(
    ([start, end]) =>
      textWidth(start, scale, strong) + LABEL_CLEAR + textWidth(end, scale, strong) <= width,
  );

/** Moves label positions apart, keeping their order, so no two are closer than `gap`. */
export function spread(at: ReadonlyArray<number>, gap: number, low: number, high: number) {
  const order = at.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  let floor = low;
  for (const place of order) {
    place.y = Math.max(place.y, floor);
    floor = place.y + gap;
  }
  let ceiling = high;
  for (const place of [...order].reverse()) {
    place.y = Math.min(place.y, ceiling);
    ceiling = place.y - gap;
  }
  const placed = [...at];
  for (const { y, index } of order) {
    placed[index] = y;
  }
  return placed;
}

/** The labels that fit side by side: the first and last always, then each that clears the one before. */
export function clearLabels<T extends { x: number; width: number }>(
  labels: ReadonlyArray<T>,
  gap = LABEL_CLEAR,
): Array<T> {
  const last = labels.at(-1);
  if (!last || labels.length < 3) {
    return [...labels];
  }
  let end = Number.NEGATIVE_INFINITY;
  return labels.filter((item, i) => {
    const fits = i === 0 || item === last || (item.x >= end && item.x + item.width + gap <= last.x);
    if (fits) {
      end = item.x + item.width + gap;
    }
    return fits;
  });
}

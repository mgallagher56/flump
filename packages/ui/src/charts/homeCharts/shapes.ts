import {
  ALLOWANCE_NAMES,
  allowanceUse,
  blockName,
  changeInWords,
  dateAheadName,
  dateAheadWhen,
  dayLevelNames,
  farAhead,
  GOAL_UNNAMED,
  HOME_PATH,
  homeChartKeyName,
  INVOICE_MONTHS,
  leftOverInWords,
  OWN_AND_OWE,
  RETIREMENT_SOURCE_NAMES,
  retirementTarget,
  signed,
  stepName,
  PAY_SPLIT_LABELS,
} from "@flump/copy/homeCharts";
import type {
  AllowanceKey,
  AllowancesFigures,
  BarFigures,
  BillMonthsFigures,
  BlocksFigures,
  DateAheadKind,
  DatesAheadFigures,
  DaysWorkedFigures,
  DebtPathFigures,
  GoalMarksFigures,
  HomeChartFigures,
  HomeChartGroup,
  HomePathFigures,
  InAndOutFigures,
  InvoiceMonthsFigures,
  LineFigures,
  OwnAndOweFigures,
  PaySplitFigures,
  PensionPathFigures,
  PieFigures,
  RetirementIncomeFigures,
  RetirementIncomeSource,
  StepsFigures,
  TaxStepsFigures,
  ThenAndNowFigures,
} from "@flump/finance-engine/home-charts";
import { axisTickLabels, formatCurrency, formatMonthYear } from "@flump/format";
import {
  bar,
  bigLabelSize,
  clearLabels,
  emptyScene,
  endsFit,
  fitText,
  holdsLabels,
  label,
  labelSize,
  roundScale,
  spread,
  textWidth,
} from "./scene";
import type { HomeChartScene, Scale, SceneMark, SceneRoom, SceneTone } from "./scene";

const pounds = (amount: number): string => formatCurrency(Math.round(amount));
const shortMonth = (month: string): string => formatMonthYear(`${month}-01`);
const monthOnly = (month: string): string => shortMonth(month).slice(0, 3);

/** Under this the list goes below the drawing and names sit above their lines. */
const NARROW = 440;

/** One colour for each kind of account wherever it is drawn, never by its size. */
const GROUP_TONES: Readonly<Record<HomeChartGroup, SceneTone>> = {
  cash: "series4",
  savings: "series2",
  investments: "series5",
  pensions: "series6",
  property: "series1",
  other: "other",
  debts: "series3",
  mortgages: "series8",
  studentLoans: "other",
};

const BUDGET_TONES: Readonly<Record<string, SceneTone>> = {
  housing: "series1",
  debt: "series3",
  savings: "series2",
  bills: "series4",
  expenses: "series5",
  other: "other",
  leftOver: "leftOver",
};

const DATE_TONES: Readonly<Record<DateAheadKind, SceneTone>> = {
  fixedRate: "series1",
  zeroPercent: "series3",
  selfAssessment: "series4",
  budgetLine: "series5",
};

const isGroup = (key: string): key is HomeChartGroup => Object.hasOwn(GROUP_TONES, key);
const toneOf = (key: string): SceneTone => (isGroup(key) ? GROUP_TONES[key] : "series1");

/** The colour of a part in the editor's list, as its chart draws it. */
export const homeChartPartTone = (source: string, part: { key: string; group?: string }) =>
  source === "budget" ? (BUDGET_TONES[part.key] ?? "other") : toneOf(part.group ?? part.key);

const PIE_ACROSS = 208;
/** A slice narrower than this holds no share: only its row says it. */
const SHARE_FROM = 0.09;

function pieScene(pie: PieFigures, { width, textScale }: SceneRoom): HomeChartScene {
  // The pie grows with the text, so a share still fits in its slice.
  const across = Math.min(PIE_ACROSS * textScale, width);
  const shareScale = Math.max(1, across / PIE_ACROSS);
  const r = across / 2;
  const at = (turn: number, reach = r - 1): string => {
    const angle = (turn - 0.25) * 2 * Math.PI;
    return `${(r + reach * Math.cos(angle)).toFixed(2)} ${(r + reach * Math.sin(angle)).toFixed(2)}`;
  };
  const scene = emptyScene(across, across);
  const budget = pie.of !== "owned";
  pie.slices.forEach(({ key, amount, share, start, end }, row) => {
    const tone = budget ? (BUDGET_TONES[key] ?? "other") : toneOf(key);
    const paint = tone === "leftOver" ? { fill: "other" as const, fade: 0.22 } : { fill: tone };
    const whole = end - start > 0.9999;
    scene.marks.push(
      whole
        ? { shape: "circle", cx: r, cy: r, r: r - 1, ...paint }
        : {
            shape: "path",
            d: `M${r} ${r}L${at(start)}A${r - 1} ${r - 1} 0 ${end - start > 0.5 ? 1 : 0} 1 ${at(end)}Z`,
            ...paint,
            stroke: "card",
            strokeWidth: 3,
          },
    );
    const middle = ((start + end) / 2 - 0.25) * 2 * Math.PI;
    const reach = whole ? 0 : r * 0.66;
    const x = r + reach * Math.cos(middle);
    const y = r + reach * Math.sin(middle);
    if (end - start >= SHARE_FROM) {
      scene.marks.push(
        label(share, x, y + bigLabelSize(shareScale) * 0.36, shareScale, {
          anchor: "middle",
          strong: true,
          big: true,
          tone: tone === "leftOver" ? "text" : "card",
        }),
      );
    }
    scene.hits.push({ row, x: 0, y: 0, width: across, height: across, slice: { start, end } });
    scene.rows.push({
      label: homeChartKeyName(key, budget ? "budget" : "accounts"),
      detail: `${pounds(amount)} (${share})`,
      tone,
    });
  });
  scene.beside = width >= NARROW * textScale;
  return scene;
}

interface Plot {
  left: number;
  right: number;
  top: number;
  bottom: number;
  y: (value: number) => number;
}

const LABEL_GAP = 8;

/** How wide the amounts down the left are. */
const scaleRoom = ({ ticks }: Scale, textScale: number): number =>
  Math.max(...axisTickLabels(ticks).map((name) => textWidth(name, textScale))) + LABEL_GAP;

/** The room for an amounts scale down the left, with a faint line across at each amount. */
function amountsScale(
  scene: HomeChartScene,
  scale: Scale,
  room: SceneRoom,
  edges: { top: number; bottom: number; right: number },
): Plot {
  const names = axisTickLabels(scale.ticks);
  const left = scaleRoom(scale, room.textScale);
  const y = (value: number): number =>
    edges.top + ((scale.high - value) / (scale.high - scale.low)) * (edges.bottom - edges.top);
  scale.ticks.forEach((tick, i) => {
    scene.marks.push(
      {
        shape: "line",
        x1: left,
        x2: edges.right,
        y1: y(tick),
        y2: y(tick),
        stroke: tick === 0 ? "baseline" : "grid",
        strokeWidth: 1,
      },
      label(names[i] ?? "", 0, y(tick) + labelSize(room.textScale) * 0.35, room.textScale),
    );
  });
  return { left, ...edges, y };
}

interface PlacedName {
  name: string;
  /** Where it starts, and how wide it is. */
  x: number;
  width: number;
  /** Where it hangs from. */
  at: number;
  anchor: "start" | "middle" | "end";
}

/** Names under a row of marks: as many as fit, always the first and the last. */
function namesUnder(
  scene: HomeChartScene,
  names: ReadonlyArray<string>,
  xOf: (index: number) => number,
  y: number,
  edges: { left: number; right: number },
  scale: number,
): void {
  const placed = names.map((name, i): PlacedName => {
    const width = textWidth(name, scale);
    const middle = xOf(i);
    // Hung from the edge it meets: the width is a guess, and a wider word must grow inwards.
    if (middle - width / 2 < edges.left) {
      return { name, x: edges.left, width, at: edges.left, anchor: "start" };
    }
    if (middle + width / 2 > edges.right) {
      return { name, x: edges.right - width, width, at: edges.right, anchor: "end" };
    }
    return { name, x: middle - width / 2, width, at: middle, anchor: "middle" };
  });
  // The first name slides back from under its mark as far as the edge to clear the last. Where both
  // still meet, the scene is drawn again with smaller labels (`homeChartScene`).
  const [first] = placed;
  const lastX = placed.at(-1)?.x ?? 0;
  if (first && placed.length > 1 && first.x + first.width + LABEL_GAP > lastX) {
    first.x = Math.max(edges.left, lastX - LABEL_GAP - first.width);
    first.at = first.x;
    first.anchor = "start";
  }
  for (const { name, at, anchor } of clearLabels(placed)) {
    scene.marks.push(label(name, at, y, scale, { anchor }));
  }
}

const PLOT_HEIGHT = 200;
const PATH_WIDTH = 2.5;
/** Room for the dot at the end of a line. */
const END_DOT = 6;

const polyline = (points: ReadonlyArray<readonly [number, number]>): string =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;

function lineScene(line: LineFigures, room: SceneRoom): HomeChartScene {
  const { width, textScale } = room;
  const all = line.lines.flatMap(({ values }) => values);
  const foot = 26 * textScale;
  // Half a label stands above the top line of the scale.
  const top = Math.max(12, labelSize(textScale) * 0.6);
  const scene = emptyScene(width, PLOT_HEIGHT + top + foot);
  const ends = line.lines.map(({ values }) => pounds(values.at(-1) ?? 0));
  const endRoom = Math.max(...ends.map((end) => textWidth(end, textScale, true))) + 10;
  const scale = roundScale(Math.min(...all), Math.max(...all));
  // Where the amounts at both sides would squeeze the lines, the key alone holds the latest ones.
  const endsShown = width - endRoom - scaleRoom(scale, textScale) >= width / 2;
  const plot = amountsScale(scene, scale, room, {
    top,
    bottom: top + PLOT_HEIGHT,
    right: endsShown ? width - endRoom : width - END_DOT,
  });
  const last = line.months.length - 1;
  const x = (i: number): number => plot.left + (i / last) * (plot.right - plot.left);
  const labels = spread(
    line.lines.map(({ values }) => plot.y(values.at(-1) ?? 0)),
    labelSize(textScale) * 1.25,
    8,
    plot.bottom + 4,
  );
  const names = line.months.map(({ month }, i) => (i === last ? "Now" : shortMonth(month)));
  const step = Math.max(1, Math.ceil(last / 3));
  const named = names
    .map((name, i) => ({ name, i }))
    .filter(({ i }) => i % step === 0 || i === last);
  namesUnder(
    scene,
    named.map(({ name }) => name),
    (i) => x(named[i]?.i ?? 0),
    plot.bottom + 20 * textScale,
    { left: 0, right: width },
    textScale,
  );
  line.lines.forEach(({ key, values }, i) => {
    const tone = toneOf(key);
    const endY = plot.y(values.at(-1) ?? 0);
    scene.marks.push(
      {
        shape: "path",
        d: polyline(values.map((value, m) => [x(m), plot.y(value)])),
        stroke: tone,
        strokeWidth: PATH_WIDTH,
      },
      {
        shape: "circle",
        cx: plot.right,
        cy: endY,
        r: 4.5,
        ...(line.months[last]?.carried
          ? { fill: "card", stroke: tone, strokeWidth: 2 }
          : { fill: tone, stroke: "card", strokeWidth: 2 }),
      },
    );
    if (endsShown) {
      scene.marks.push(
        label(ends[i] ?? "", width, (labels[i] ?? endY) + labelSize(textScale) * 0.35, textScale, {
          anchor: "end",
          strong: true,
        }),
      );
    }
    if (line.lines.length > 1 || !endsShown) {
      // The amount at the line's end, so a line is told by more than its colour (UX C4).
      scene.key.push({ label: `${homeChartKeyName(key)}: ${ends[i] ?? ""}`, tone });
    }
  });
  const slot = (plot.right - plot.left) / last;
  scene.hits.push(
    ...line.months.map((_, row) => ({
      row,
      x: x(row) - slot / 2,
      y: 0,
      width: slot,
      height: plot.bottom,
    })),
  );
  scene.cursor = "line";
  return scene;
}

/** Names under one row of bars (UX C7). */
const MOST_NAMES = 6;

interface MonthColumn {
  month: string;
  /** Null for a month that is not known, which has no bar. */
  value: number | null;
  /** Stands on the bar in a paler fill: an amount still to come. */
  pale?: number;
  /** The row of the chart's table that a pointer shows. Null for a month the table leaves out. */
  row: number | null;
}

/** A bar for each month, with the amount written over one of them. */
function monthColumns(
  columns: ReadonlyArray<MonthColumn>,
  { tone, marked }: { tone: SceneTone; marked: string },
  room: SceneRoom,
): HomeChartScene {
  const { width, textScale } = room;
  const heightOf = ({ value, pale = 0 }: MonthColumn): number => (value ?? 0) + pale;
  const known = columns.map(heightOf);
  const top = 26 * textScale;
  const scene = emptyScene(width, top + PLOT_HEIGHT + 26 * textScale);
  const plot = amountsScale(scene, roundScale(Math.min(...known), Math.max(...known)), room, {
    top,
    bottom: top + PLOT_HEIGHT,
    right: width,
  });
  const slot = (width - plot.left) / columns.length;
  const across = Math.min(34, slot * 0.72);
  const zero = plot.y(0);
  columns.forEach(({ value, pale = 0, row }, i) => {
    const x = plot.left + slot * i + (slot - across) / 2;
    if (value !== null && (value !== 0 || pale === 0)) {
      scene.marks.push(bar(x, zero, across, plot.y(value), tone, pale > 0 ? 0 : 4));
    }
    if (pale > 0) {
      const from = plot.y(value ?? 0);
      const to = plot.y((value ?? 0) + pale);
      scene.marks.push({
        shape: "rect",
        x: x + 1,
        y: to + 1,
        width: across - 2,
        height: Math.max(1, from - to - 2),
        radius: 3,
        fill: tone,
        fade: 0.2,
        stroke: tone,
        strokeWidth: 1.5,
      });
    }
    if (row !== null) {
      scene.hits.push({ row, x: plot.left + slot * i, y: top, width: slot, height: PLOT_HEIGHT });
    }
  });
  const step = Math.ceil(columns.length / MOST_NAMES);
  const named = columns.flatMap(({ month }, i) =>
    (columns.length - 1 - i) % step === 0 ? [{ name: monthOnly(month), i }] : [],
  );
  namesUnder(
    scene,
    named.map(({ name }) => name),
    (i) => plot.left + slot * ((named[i]?.i ?? 0) + 0.5),
    plot.bottom + 20 * textScale,
    { left: plot.left, right: width },
    textScale,
  );
  const at = columns.findIndex(({ month }) => month === marked);
  const amount = pounds(known[at] ?? 0);
  const wide = textWidth(amount, textScale, true);
  const middle = Math.min(
    Math.max(plot.left + slot * (at + 0.5), plot.left + wide / 2),
    width - wide / 2,
  );
  const under = known.flatMap((height, i) =>
    Math.abs(plot.left + slot * (i + 0.5) - middle) < (wide + across) / 2
      ? [plot.y(Math.max(0, height))]
      : [],
  );
  scene.marks.push(
    label(amount, middle, Math.min(...under) - 8, textScale, { anchor: "middle", strong: true }),
  );
  scene.cursor = "band";
  return scene;
}

const barScene = (bars: BarFigures, room: SceneRoom): HomeChartScene =>
  monthColumns(
    bars.bars.map((each, row) => ({ ...each, row })),
    { tone: bars.of === "takeHome" ? "series5" : "series1", marked: bars.latest.month },
    room,
  );

/** The month with the most in it, the first where two are the same. */
const largestMonth = (columns: ReadonlyArray<{ month: string; amount: number }>): string =>
  columns.reduce((most, each) => (each.amount > most.amount ? each : most), {
    month: "",
    amount: 0,
  }).month;

function billScene({ months }: BillMonthsFigures, room: SceneRoom): HomeChartScene {
  const due = months.filter(({ amount }) => amount > 0);
  return monthColumns(
    months.map((each) => ({
      month: each.month,
      value: each.amount > 0 ? each.amount : null,
      row: each.amount > 0 ? due.indexOf(each) : null,
    })),
    { tone: "series4", marked: largestMonth(months) },
    room,
  );
}

function invoiceScene({ months, waiting }: InvoiceMonthsFigures, room: SceneRoom): HomeChartScene {
  const scene = monthColumns(
    months.map((each, row) => ({
      month: each.month,
      value: each.paid > 0 ? each.paid : null,
      pale: each.waiting,
      row,
    })),
    {
      tone: "series5",
      marked: largestMonth(
        months.map((each) => ({ month: each.month, amount: each.paid + each.waiting })),
      ),
    },
    room,
  );
  if (waiting > 0) {
    scene.key.push(
      { label: INVOICE_MONTHS.paid, tone: "series5" },
      { label: INVOICE_MONTHS.waiting, tone: "series5", fade: 0.2 },
    );
  }
  return scene;
}

const PAY_TONES: Readonly<Record<PaySplitFigures["shares"][number]["part"], SceneTone>> = {
  takeHome: "series5",
  incomeTax: "series4",
  nationalInsurance: "series8",
  pension: "series6",
  studentLoan: "other",
};
const RETIREMENT_TONES: Readonly<Record<RetirementIncomeSource, SceneTone>> = {
  statePension: "series4",
  pensions: "series6",
  otherPots: "series5",
};

const SPLIT_BAR = 44;
/** The least a part is drawn, so a small one can still be seen. */
const LEAST_PART = 3;

/** One bar split into its parts, with a list under it, and a mark at a target where there is one. */
function splitScene(
  parts: ReadonlyArray<{ label: string; detail: string; amount: number; tone: SceneTone }>,
  target: number | null,
  { width, textScale }: SceneRoom,
): HomeChartScene {
  const total = parts.reduce((sum, { amount }) => sum + amount, 0);
  const whole = Math.max(total, target ?? 0);
  const top = target === null ? 0 : 26 * textScale;
  const scene = emptyScene(width, top + SPLIT_BAR);
  let from = 0;
  parts.forEach(({ label: name, detail, amount, tone }, row) => {
    const to = from + (amount / whole) * width;
    const across = Math.max(LEAST_PART, to - from - 2);
    const x = Math.min(from, width - across);
    scene.marks.push({
      shape: "rect",
      x,
      y: top,
      width: across,
      height: SPLIT_BAR,
      radius: 4,
      fill: tone,
    });
    scene.hits.push({ row, x, y: top, width: across, height: SPLIT_BAR });
    scene.rows.push({ label: name, detail, tone });
    from = to;
  });
  if (target !== null) {
    const x = Math.min(width - 1, (target / whole) * width);
    if (target > total) {
      scene.marks.push({
        shape: "rect",
        x: from + 1,
        y: top + 1,
        width: Math.max(1, x - from - 2),
        height: SPLIT_BAR - 2,
        radius: 4,
        fill: "other",
        fade: 0.18,
      });
    }
    const name = retirementTarget(target);
    const wide = textWidth(name, textScale, true);
    scene.marks.push(
      {
        shape: "line",
        x1: x,
        x2: x,
        y1: top - 6,
        y2: top + SPLIT_BAR,
        stroke: "text",
        strokeWidth: 2,
      },
      label(name, Math.min(width, Math.max(wide, x)), top - 12, textScale, {
        anchor: "end",
        strong: true,
      }),
    );
  }
  return scene;
}

const paySplitScene = ({ shares }: PaySplitFigures, room: SceneRoom): HomeChartScene =>
  splitScene(
    shares.map(({ part, amount, share }) => ({
      label: PAY_SPLIT_LABELS[part],
      detail: `${pounds(amount)} (${share})`,
      amount,
      tone: PAY_TONES[part],
    })),
    null,
    room,
  );

const retirementScene = (
  { sources, target }: RetirementIncomeFigures,
  room: SceneRoom,
): HomeChartScene =>
  splitScene(
    sources.map(({ source, amount }) => ({
      label: RETIREMENT_SOURCE_NAMES[source],
      detail: farAhead(amount),
      amount,
      tone: RETIREMENT_TONES[source],
    })),
    target,
    room,
  );

interface Band {
  low: ReadonlyArray<number>;
  high: ReadonlyArray<number>;
  tone: SceneTone;
  fade: number;
}

/** Shaded areas over the time ahead, with a dotted line for each amount followed (UX C5). */
function pathScene(
  {
    names,
    bands,
    lines,
  }: {
    names: ReadonlyArray<string>;
    bands: ReadonlyArray<Band>;
    lines: ReadonlyArray<{ values: ReadonlyArray<number>; tone: SceneTone }>;
  },
  room: SceneRoom,
): HomeChartScene {
  const { width, textScale } = room;
  const top = Math.max(12, labelSize(textScale) * 0.6);
  const scene = emptyScene(width, top + PLOT_HEIGHT + 26 * textScale);
  const most = Math.max(...bands.flatMap(({ high }) => high));
  const plot = amountsScale(scene, roundScale(0, most), room, {
    top,
    bottom: top + PLOT_HEIGHT,
    right: width - 2,
  });
  const last = names.length - 1;
  const x = (i: number): number => plot.left + (i / last) * (plot.right - plot.left);
  const along = (values: ReadonlyArray<number>) =>
    values.map((value, i) => [x(i), plot.y(value)] as const);
  scene.marks.push(
    ...bands.map(({ low, high, tone, fade }): SceneMark => ({
      shape: "path",
      d: `${polyline([...along(high), ...along(low).reverse()])}Z`,
      fill: tone,
      fade,
    })),
    ...lines.map(({ values, tone }): SceneMark => ({
      shape: "path",
      d: polyline(along(values)),
      stroke: tone,
      strokeWidth: PATH_WIDTH,
      dotted: true,
    })),
  );
  const step = Math.max(1, Math.ceil(last / 3));
  const named = names
    .map((name, i) => ({ name, i }))
    .filter(({ i }) => i % step === 0 || i === last);
  namesUnder(
    scene,
    named.map(({ name }) => name),
    (i) => x(named[i]?.i ?? 0),
    plot.bottom + 20 * textScale,
    { left: 0, right: width },
    textScale,
  );
  const slot = (plot.right - plot.left) / last;
  scene.hits.push(
    ...names.map((_, row) => ({
      row,
      x: x(row) - slot / 2,
      y: 0,
      width: slot,
      height: plot.bottom,
    })),
  );
  scene.cursor = "line";
  return scene;
}

const fromNow = (months: ReadonlyArray<{ month: string }>): Array<string> =>
  months.map(({ month }, i) => (i === 0 ? "Now" : shortMonth(month)));

function debtScene({ points }: DebtPathFigures, room: SceneRoom): HomeChartScene {
  const owed = points.map((point) => point.owed);
  return pathScene(
    {
      names: fromNow(points),
      bands: [{ low: owed.map(() => 0), high: owed, tone: "series3", fade: 0.2 }],
      lines: [{ values: owed, tone: "series3" }],
    },
    room,
  );
}

function pensionScene({ points }: PensionPathFigures, room: SceneRoom): HomeChartScene {
  const pots = (growth: "lower" | "middle" | "higher") => points.map((point) => point.pots[growth]);
  return pathScene(
    {
      names: points.map(({ age }, i) => (i === 0 ? "Now" : `${age}`)),
      bands: [{ low: pots("lower"), high: pots("higher"), tone: "series6", fade: 0.22 }],
      lines: [{ values: pots("middle"), tone: "series6" }],
    },
    room,
  );
}

function homeScene({ points, value }: HomePathFigures, room: SceneRoom): HomeChartScene {
  const owed = points.map((point) => point.owed);
  const scene = pathScene(
    {
      names: fromNow(points),
      bands: [
        { low: owed, high: owed.map(() => value), tone: "series1", fade: 0.45 },
        { low: owed.map(() => 0), high: owed, tone: "series8", fade: 0.3 },
      ],
      lines: [{ values: owed, tone: "series8" }],
    },
    room,
  );
  scene.key.push(
    { label: HOME_PATH.yours, tone: "series1", fade: 0.45 },
    { label: HOME_PATH.owed, tone: "series8", fade: 0.3 },
  );
  return scene;
}

const ALLOWANCE_TONES: Readonly<Record<AllowanceKey, SceneTone>> = {
  isa: "series5",
  savingsInterest: "series2",
  dividends: "series6",
};
const ALLOWANCE_BAR = 14;

/** A bar for each allowance, filled as far as it is used. */
function allowancesScene(
  { allowances }: AllowancesFigures,
  { width, textScale }: SceneRoom,
): HomeChartScene {
  const each = 48 * textScale + ALLOWANCE_BAR;
  const scene = emptyScene(width, each * allowances.length);
  allowances.forEach(({ key, used, allowance }, row) => {
    const top = each * row;
    const name = ALLOWANCE_NAMES[key];
    const amount = allowanceUse(used, allowance);
    // The amount goes under the name where the two do not fit on one line.
    const oneLine = endsFit([[name, amount]], width, textScale);
    const nameAt = top + (oneLine ? 34 : 16) * textScale;
    const track = { x: 0, y: top + 42 * textScale, height: ALLOWANCE_BAR, radius: 7 };
    scene.marks.push(
      label(name, 0, nameAt, textScale, { tone: "text" }),
      oneLine
        ? label(amount, width, nameAt, textScale, { anchor: "end", strong: true })
        : label(amount, 0, top + 34 * textScale, textScale, { strong: true }),
      { ...track, shape: "rect", width, fill: "other", fade: 0.22 },
    );
    if (used > 0) {
      scene.marks.push({
        ...track,
        shape: "rect",
        width: Math.max(ALLOWANCE_BAR, Math.min(1, used / allowance) * width),
        fill: ALLOWANCE_TONES[key],
      });
    }
    scene.hits.push({ row, x: 0, y: top, width, height: each });
  });
  return scene;
}

const STEP_ROW = 34;
/** How deep a step's bar is where the steps run down the page. */
const STEP_BAR = 20;
const STEP_SLOT = 76;
/** From one line of a wrapped name to the next. */
const NAME_LINE = 16;
/** From a name to its amount, or to its next line. */
const AMOUNT_LINE = 18;

/** Splits a name onto lines no wider than the room. */
function wrap(text: string, room: number, scale: number): Array<string> {
  const lines: Array<string> = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && textWidth(`${last} ${word}`, scale) <= room) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

interface StepDrawn {
  name: string;
  amount: string;
  from: number;
  to: number;
  tone: SceneTone | null;
}

/** A step's own colour, or the outline that marks the total. */
const stepPaint = (tone: SceneTone | null) =>
  tone ? { fill: tone } : { fill: "subtle" as const, stroke: "text" as const, strokeWidth: 1.75 };

function stepsScene(steps: StepsFigures, room: SceneRoom): HomeChartScene {
  const { width, textScale } = room;
  const all: Array<StepDrawn> = [
    ...steps.steps.map(({ key, effect, from, to }) => ({
      name: stepName(key, effect),
      amount: signed(effect),
      from,
      to,
      tone: toneOf(key),
    })),
    { name: "Change", amount: signed(steps.change), from: 0, to: steps.change, tone: null },
  ];
  const reached = all.flatMap(({ from, to }) => [from, to]);
  const low = Math.min(0, ...reached);
  const high = Math.max(low + 1, ...reached);
  const amountsFit = Math.max(...all.map(({ amount }) => textWidth(amount, textScale, true))) + 6;
  if (width / all.length >= Math.max(STEP_SLOT * textScale, amountsFit)) {
    const slot = width / all.length;
    const across = Math.min(48, slot - 24);
    const top = 24 * textScale;
    const bottom = top + PLOT_HEIGHT - 20;
    const lines = all.map(({ name }) => wrap(name, slot - 4, textScale));
    const scene = emptyScene(
      width,
      bottom + (8 + Math.max(...lines.map(({ length }) => length)) * NAME_LINE) * textScale,
    );
    const y = (value: number): number => top + ((high - value) / (high - low)) * (bottom - top);
    scene.marks.push({
      shape: "line",
      x1: 0,
      x2: width,
      y1: y(0),
      y2: y(0),
      stroke: "baseline",
      strokeWidth: 1,
    });
    all.forEach(({ amount, from, to, tone }, row) => {
      const x = slot * row + (slot - across) / 2;
      const upper = Math.min(y(from), y(to));
      const height = Math.max(4, Math.abs(y(from) - y(to)));
      scene.marks.push(
        { shape: "rect", x, y: upper, width: across, height, radius: 3, ...stepPaint(tone) },
        label(amount, slot * (row + 0.5), upper - 7, textScale, { anchor: "middle", strong: true }),
        ...(lines[row] ?? []).map((text, i) =>
          label(text, slot * (row + 0.5), bottom + (18 + i * NAME_LINE) * textScale, textScale, {
            anchor: "middle",
            strong: tone === null,
          }),
        ),
      );
      if (tone) {
        scene.marks.push({
          shape: "line",
          x1: x + across + 2,
          x2: slot * (row + 1) + (slot - across) / 2 - 2,
          y1: y(to),
          y2: y(to),
          stroke: "baseline",
          strokeWidth: 1,
        });
      }
      scene.hits.push({ row, x: slot * row, y: 0, width: slot, height: bottom });
    });
    return scene;
  }
  const rowHeight = STEP_ROW * textScale;
  const nameRoom = Math.max(...all.map(({ name }) => textWidth(name, textScale, true)));
  const stacked = width - nameRoom - amountsFit < 90;
  const lines = all.map(({ name }) => (stacked ? wrap(name, width, textScale) : [name]));
  // Where the amounts would squeeze the bars, each goes under its name and the bars run full width.
  const amountAbove = stacked && width - amountsFit < width / 2;
  const amountY = (row: number): number =>
    (14 + ((lines[row]?.length ?? 1) - 1) * NAME_LINE + AMOUNT_LINE) * textScale;
  const heights = lines.map(({ length }, row) =>
    amountAbove
      ? amountY(row) + STEP_BAR + 14 * textScale
      : stacked
        ? rowHeight * 1.6 + (length - 1) * NAME_LINE * textScale
        : rowHeight,
  );
  const tops = heights.map((_, row) => heights.slice(0, row).reduce((sum, high) => sum + high, 0));
  const left = stacked ? 0 : nameRoom + 8;
  // Two points in from the edge, so the outline of the total is whole.
  const right = amountAbove ? width - 2 : width - amountsFit;
  const scene = emptyScene(
    width,
    heights.reduce((sum, high) => sum + high, 0),
  );
  const x = (value: number): number => left + ((value - low) / (high - low)) * (right - left);
  all.forEach(({ amount, from, to, tone }, row) => {
    const top = tops[row] ?? 0;
    const height = heights[row] ?? rowHeight;
    const middle = amountAbove
      ? top + amountY(row) + STEP_BAR / 2 + 6 * textScale
      : top + height - rowHeight / 2;
    scene.marks.push({
      shape: "line",
      x1: x(0),
      x2: x(0),
      // Under a name that has a line of its own, never through its letters.
      y1: stacked ? middle - 14 : top,
      y2: stacked ? middle + 14 : top + height,
      stroke: "baseline",
      strokeWidth: 1,
    });
    const length = Math.max(4, Math.abs(x(to) - x(from)));
    const start = Math.min(x(from), x(to), width - length);
    scene.marks.push(
      ...(lines[row] ?? []).map((text, i) =>
        label(
          text,
          0,
          stacked ? top + (14 + i * NAME_LINE) * textScale : middle + 5 * textScale,
          textScale,
          { strong: tone === null },
        ),
      ),
      {
        shape: "rect",
        x: start,
        y: middle - STEP_BAR / 2,
        width: length,
        height: STEP_BAR,
        radius: 3,
        ...stepPaint(tone),
      },
      amountAbove
        ? label(amount, 0, top + amountY(row), textScale, { strong: true })
        : label(amount, start + length + 6, middle + 5 * textScale, textScale, { strong: true }),
    );
    scene.hits.push({ row, x: 0, y: top, width, height });
  });
  return scene;
}

function ownAndOweScene(both: OwnAndOweFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const { months } = both;
  const top = 24 * textScale;
  const plot = PLOT_HEIGHT - 10;
  const mostOwned = Math.max(...months.map(({ own }) => own));
  const mostOwed = Math.max(...months.map(({ owe }) => owe));
  const each = plot / Math.max(1, mostOwned + mostOwed);
  const zero = top + mostOwned * each;
  const scene = emptyScene(width, top + plot + 50 * textScale);
  const slot = width / months.length;
  const across = Math.min(30, slot * 0.76);
  months.forEach(({ own, owe }, row) => {
    const x = slot * row + (slot - across) / 2;
    if (own > 0) {
      scene.marks.push(bar(x, zero - 1, across, zero - Math.max(2, own * each), "series1"));
    }
    if (owe > 0) {
      scene.marks.push(bar(x, zero + 1, across, zero + Math.max(2, owe * each), "series3"));
    }
    scene.hits.push({ row, x: slot * row, y: top, width: slot, height: plot });
  });
  scene.marks.push({
    shape: "line",
    x1: 0,
    x2: width,
    y1: zero,
    y2: zero,
    stroke: "baseline",
    strokeWidth: 1,
  });
  const first = months[0];
  const now = months.at(-1);
  // Where both ends do not fit on one line, the latest amounts stay.
  const bothEnds =
    first !== undefined &&
    now !== undefined &&
    endsFit(
      [
        [pounds(first.own), pounds(now.own)],
        [pounds(first.owe), pounds(now.owe)],
      ],
      width,
      textScale,
    );
  for (const end of ["start", "end"] as const) {
    const month = end === "start" ? first : now;
    if (!month || (end === "start" && !bothEnds)) {
      continue;
    }
    const x = end === "start" ? 0 : width;
    const written = Math.max(textWidth(pounds(month.own), textScale, true), 1);
    const covered = months.filter((_, i) =>
      end === "start" ? slot * i < written : slot * (i + 1) > width - written,
    );
    const above = Math.max(...covered.map(({ own }) => own));
    const below = Math.max(...covered.map(({ owe }) => owe));
    scene.marks.push(
      label(pounds(month.own), x, zero - above * each - 8, textScale, {
        anchor: end,
        strong: true,
      }),
      label(pounds(month.owe), x, zero + below * each + 18 * textScale, textScale, {
        anchor: end,
        strong: true,
      }),
    );
  }
  const last = months.length - 1;
  const step = Math.max(1, Math.ceil(last / 3));
  const named = months
    .map(({ month }, i) => ({ name: i === last ? "Now" : shortMonth(month), i }))
    .filter(({ i }) => i % step === 0 || i === last);
  namesUnder(
    scene,
    named.map(({ name }) => name),
    (i) => slot * ((named[i]?.i ?? 0) + 0.5),
    scene.height - 6 * textScale,
    { left: 0, right: width },
    textScale,
  );
  scene.key.push(
    { label: OWN_AND_OWE.own, tone: "series1" },
    { label: OWN_AND_OWE.owe, tone: "series3" },
  );
  scene.cursor = "band";
  return scene;
}

const BLOCK_GAP = 3;

function blocksScene(blocks: BlocksFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const height = Math.min(190, width / 2);
  const scene = emptyScene(width, height);
  blocks.blocks.forEach((block, row) => {
    const tone = block.group ? GROUP_TONES[block.group] : "other";
    const x = block.x * width;
    const y = block.y * height;
    const across = Math.max(2, block.width * width - BLOCK_GAP);
    const down = Math.max(2, block.height * height - BLOCK_GAP);
    const name = blockName(block, blocks.lessMortgage);
    scene.marks.push({
      shape: "rect",
      x: x + 0.5,
      y: y + 0.5,
      width: across,
      height: down,
      radius: Math.min(8, across / 2, down / 2),
      fill: tone,
      fade: 0.28,
      stroke: tone,
      strokeWidth: 1,
    });
    const shown = down >= 32 * textScale ? fitText(name, across - 20, textScale, true) : "";
    if (shown) {
      scene.marks.push(label(shown, x + 11, y + 22 * textScale, textScale, { strong: true }));
    }
    scene.hits.push({ row, x, y, width: across, height: down });
    scene.rows.push({ label: name, detail: pounds(block.amount), tone });
  });
  return scene;
}

const GOAL_LABEL_ROOM = 70;

function goalScene(goals: GoalMarksFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const top = 12;
  const height = 230;
  const bottom = top + height;
  const scene = emptyScene(width, bottom + 24 * textScale);
  const slot = width / goals.columns.length;
  const across = Math.min(56, Math.max(28, slot * 0.28));
  const labelled = slot - across - 24 >= GOAL_LABEL_ROOM * textScale;
  let row = 0;
  goals.columns.forEach((column, i) => {
    const x = slot * i;
    const y = (at: number): number => bottom - at * height;
    scene.marks.push({
      shape: "rect",
      x,
      y: top,
      width: across,
      height,
      radius: 8,
      fill: "series2",
      fade: 0.16,
    });
    if (column.filled > 0) {
      scene.marks.push(bar(x, bottom, across, y(column.filled), "series2", 6));
    }
    const labels = spread(
      column.marks.map(({ at }) => y(at)),
      labelSize(textScale) * 1.3,
      top,
      bottom,
    );
    column.marks.forEach((mark, m) => {
      const at = y(mark.at);
      const beside = labels[m] ?? at;
      scene.marks.push({
        shape: "line",
        x1: x,
        x2: x + across + 6,
        y1: at,
        y2: at,
        stroke: "text",
        strokeWidth: 2,
      });
      const name = mark.label || GOAL_UNNAMED;
      if (labelled) {
        if (Math.abs(beside - at) > 1) {
          scene.marks.push({
            shape: "line",
            x1: x + across + 6,
            x2: x + across + 14,
            y1: at,
            y2: beside,
            stroke: "text",
            strokeWidth: 1,
          });
        }
        scene.marks.push(
          label(
            fitText(name, slot - across - 24, textScale),
            x + across + 17,
            beside + labelSize(textScale) * 0.35,
            textScale,
            { tone: "text" },
          ),
        );
      }
      scene.hits.push({ row, x, y: at - 9, width: slot, height: 18 });
      scene.rows.push({ label: name, detail: pounds(mark.target), tone: null });
      row += 1;
    });
    scene.marks.push(
      label(fitText(column.name, slot - 10, textScale), x, scene.height - 6 * textScale, textScale),
    );
  });
  return scene;
}

function thenAndNowScene(pairs: ThenAndNowFigures, room: SceneRoom): HomeChartScene {
  const { width, textScale } = room;
  const words = pairs.pairs.map((pair) => ({
    now: pounds(pair.now),
    change: changeInWords(pair.change, pair.owed),
  }));
  const changeRoom = Math.max(...words.map(({ change }) => textWidth(change, textScale)));
  const nowRoom = Math.max(...words.map(({ now }) => textWidth(now, textScale, true)));
  const textRoom = changeRoom + nowRoom + 28;
  const nameRoom = Math.min(
    170 * textScale,
    Math.max(...pairs.pairs.map(({ name }) => textWidth(name, textScale))) + 14,
  );
  const wide = width - textRoom - nameRoom >= 150;
  const besideName = width - textRoom;
  /** Not even the two amounts fit side by side, so the change goes under the amount. */
  const stacked = textRoom - 16 > width;
  const nameAbove =
    !wide &&
    !stacked &&
    pairs.pairs.some(({ name }) => textWidth(name, textScale) > besideName - 10);
  const names = pairs.pairs.map(({ name }) =>
    stacked || nameAbove ? wrap(name, width, textScale) : [name],
  );
  const moreLines = (Math.max(...names.map(({ length }) => length)) - 1) * AMOUNT_LINE;
  const rowHeight =
    (wide ? 44 : stacked ? 92 + moreLines : nameAbove ? 74 + moreLines : 56) * textScale;
  const plotBottom = rowHeight * pairs.pairs.length;
  const scene = emptyScene(width, plotBottom + 24 * textScale);
  const left = wide ? nameRoom : 0;
  const right = wide ? width - textRoom : width;
  const scale = roundScale(0, pairs.highest);
  const x = (value: number): number => left + 8 + (value / scale.high) * (right - left - 16);
  // Without room beside the names, the lines stop above each row's words and go on under them.
  const wordsEnd = (stacked ? 60 + moreLines : nameAbove ? 42 + moreLines : 24) * textScale;
  const stretches = wide
    ? [{ from: 0, to: plotBottom }]
    : pairs.pairs.map((_, row) => ({
        from: rowHeight * row + wordsEnd,
        to: rowHeight * (row + 1),
      }));
  for (const tick of scale.ticks) {
    for (const { from, to } of stretches) {
      scene.marks.push({
        shape: "line",
        x1: x(tick),
        x2: x(tick),
        y1: from,
        y2: to,
        stroke: "grid",
        strokeWidth: 1,
      });
    }
  }
  namesUnder(
    scene,
    axisTickLabels(scale.ticks),
    (i) => x(scale.ticks[i] ?? 0),
    plotBottom + 17 * textScale,
    { left, right },
    textScale,
  );
  pairs.pairs.forEach((pair, row) => {
    const tone = GROUP_TONES[pair.group];
    const y = rowHeight * row + (wide ? rowHeight / 2 : rowHeight - 14 * textScale);
    const textY = wide
      ? y + 5 * textScale
      : rowHeight * row + (stacked || nameAbove ? 36 + moreLines : 18) * textScale;
    const nameSpace = wide ? nameRoom - 10 : stacked || nameAbove ? width : besideName - 10;
    scene.marks.push(
      ...(names[row] ?? []).map((name, i, all) =>
        label(
          fitText(name, nameSpace, textScale),
          0,
          stacked || nameAbove ? textY - (all.length - i) * AMOUNT_LINE * textScale : textY,
          textScale,
          { tone: "text" },
        ),
      ),
      label(words[row]?.now ?? "", stacked ? 0 : width - changeRoom - 12, textY, textScale, {
        anchor: stacked ? "start" : "end",
        strong: true,
      }),
      label(
        words[row]?.change ?? "",
        stacked ? 0 : width,
        stacked ? textY + AMOUNT_LINE * textScale : textY,
        textScale,
        { anchor: stacked ? "start" : "end" },
      ),
      {
        shape: "line",
        x1: x(pair.before),
        x2: x(pair.now),
        y1: y,
        y2: y,
        stroke: tone,
        strokeWidth: 3,
      },
      {
        shape: "circle",
        cx: x(pair.before),
        cy: y,
        r: 5.5,
        fill: "card",
        stroke: tone,
        strokeWidth: 2,
      },
      { shape: "circle", cx: x(pair.now), cy: y, r: 6.5, fill: tone },
    );
    scene.hits.push({ row, x: 0, y: rowHeight * row, width, height: rowHeight });
  });
  scene.key.push(
    { label: shortMonth(pairs.fromMonth), tone: "muted", open: true },
    { label: "Now", tone: "muted" },
  );
  return scene;
}

function inAndOutScene(both: InAndOutFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const { months } = both;
  const all = months.flatMap(({ moneyIn, moneyOut }) => [moneyIn, moneyOut]);
  const most = Math.max(...all);
  const least = Math.min(...all);
  const range = Math.max(1, most - least);
  const top = 26 * textScale;
  const bottom = top + 150;
  const scene = emptyScene(width, bottom + 50 * textScale);
  const slot = width / months.length;
  const y = (value: number): number => top + ((most - value) / range) * (bottom - top);
  const along = (of: "moneyIn" | "moneyOut"): Array<[number, number]> =>
    months.flatMap((month, i): Array<[number, number]> => [
      [slot * i, y(month[of])],
      [slot * (i + 1), y(month[of])],
    ]);
  const line = (of: "moneyIn" | "moneyOut", stroke: SceneTone): SceneMark => ({
    shape: "path",
    d: polyline(along(of)),
    stroke,
    strokeWidth: PATH_WIDTH,
    dotted: true,
  });
  scene.marks.push(
    {
      shape: "path",
      d: `${polyline([...along("moneyIn"), ...along("moneyOut").reverse()])}Z`,
      fill: "other",
      fade: 0.18,
    },
    line("moneyIn", "series1"),
    line("moneyOut", "series5"),
    {
      shape: "line",
      x1: 0,
      x2: width,
      y1: bottom + 26 * textScale,
      y2: bottom + 26 * textScale,
      stroke: "baseline",
      strokeWidth: 1,
    },
  );
  const first = months[0];
  const last = months.at(-1);
  const namesFit = endsFit(
    [[shortMonth(first?.month ?? ""), shortMonth(last?.month ?? "")]],
    width,
    textScale,
    false,
  );
  // The two ends can swap sides, so each amount is held against the wider one at the other end.
  // Where they do not fit on one line, the first month's stay: the title is about this month.
  const sides = (month: (typeof months)[number]) =>
    [`In ${pounds(month.moneyIn)}`, `Out ${pounds(month.moneyOut)}`] as const;
  const bothEnds =
    first !== undefined &&
    last !== undefined &&
    namesFit &&
    endsFit(
      sides(first).flatMap((start) => sides(last).map((end) => [start, end] as const)),
      width,
      textScale,
    );
  for (const end of ["start", "end"] as const) {
    const month = end === "start" ? first : last;
    if (!month || (end === "end" && !bothEnds)) {
      continue;
    }
    const x = end === "start" ? 0 : width;
    const inside = Math.ceil((textWidth(`Out ${pounds(most)}`, textScale, true) + 6) / slot);
    const near = end === "start" ? months.slice(0, inside) : months.slice(-inside);
    const inOver = month.moneyIn >= month.moneyOut;
    const over = Math.min(...near.map((m) => y(Math.max(m.moneyIn, m.moneyOut)))) - 9;
    const under = Math.max(...near.map((m) => y(Math.min(m.moneyIn, m.moneyOut)))) + 18 * textScale;
    scene.marks.push(
      label(`In ${pounds(month.moneyIn)}`, x, inOver ? over : under, textScale, {
        anchor: end,
        strong: true,
      }),
      label(`Out ${pounds(month.moneyOut)}`, x, inOver ? under : over, textScale, {
        anchor: end,
        strong: true,
      }),
    );
  }
  // The amount left over, in the longest run of months that keeps it.
  let best = { start: 0, length: 0 };
  let start = 0;
  months.forEach(({ leftOver }, i) => {
    if (leftOver !== months[start]?.leftOver) {
      start = i;
    }
    if (i - start + 1 > best.length) {
      best = { start, length: i - start + 1 };
    }
  });
  const run = months[best.start];
  if (run) {
    const text = leftOverInWords(run.leftOver);
    const deep = Math.abs(y(run.moneyIn) - y(run.moneyOut));
    if (deep >= 24 * textScale && slot * best.length >= textWidth(text, textScale) + 12) {
      scene.marks.push(
        label(
          text,
          slot * (best.start + best.length / 2),
          (y(run.moneyIn) + y(run.moneyOut)) / 2 + 5 * textScale,
          textScale,
          { anchor: "middle", tone: "text" },
        ),
      );
    }
  }
  const step = Math.max(1, Math.ceil(months.length / 4));
  const named = months
    .map(({ month }, i) => ({ name: shortMonth(month), i }))
    .filter(({ i }) => i % step === 0 || i === months.length - 1);
  // With no room for both ends, the month that keeps its amounts keeps its name.
  if (!namesFit) {
    named.length = 1;
  }
  namesUnder(
    scene,
    named.map(({ name }) => name),
    (i) => slot * ((named[i]?.i ?? 0) + 0.5),
    scene.height - 5 * textScale,
    { left: 0, right: width },
    textScale,
  );
  scene.hits.push(
    ...months.map((_, row) => ({
      row,
      x: slot * row,
      y: 0,
      width: slot,
      height: bottom + 26 * textScale,
    })),
  );
  scene.cursor = "line";
  return scene;
}

/** From this width the dates sit along a line; under it they are a list. */
const TIMELINE_FROM = 640;
const LANE = 44;

/** Whether lane `a` is on the same side of the line as `b` and closer to it. */
const nearer = (a: number, b: number): boolean =>
  Math.sign(a) === Math.sign(b) && Math.abs(a) < Math.abs(b);

function datesScene(dates: DatesAheadFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const named = dates.dates.map((date) => ({
    name: dateAheadName(date),
    when: dateAheadWhen(date.date),
    tone: DATE_TONES[date.kind],
    x: 8 + date.at * (width - 16),
  }));
  const asList = (): HomeChartScene => ({
    ...emptyScene(width, 0),
    rows: named.map(({ name, when, tone }) => ({ label: name, detail: when, tone })),
  });
  if (width < TIMELINE_FROM * textScale) {
    return asList();
  }
  const lane = LANE * textScale;
  // Placed from the last date back, nearest the line first. A stem runs from its label through
  // every nearer lane, so a label must clear the stems past it, and a stem the labels before it.
  const lanes = [-1, 1, -2, 2, -3, 3].map((side) => ({
    side,
    from: Number.POSITIVE_INFINITY,
    stem: Number.POSITIVE_INFINITY,
  }));
  const placed = [...named]
    .reverse()
    .flatMap((date) => {
      const across = Math.max(
        textWidth(date.name, textScale, true),
        textWidth(date.when, textScale),
      );
      const left = Math.max(0, Math.min(date.x - 6, width - across));
      const free = lanes.find(
        ({ side, from }) =>
          left + across + 14 < from &&
          lanes.every(
            (other) =>
              (!nearer(side, other.side) || left + across + 4 < other.stem) &&
              (!nearer(other.side, side) || date.x + 4 < other.from),
          ),
      );
      if (!free) {
        return [];
      }
      free.from = left;
      free.stem = date.x;
      return [{ ...date, left, side: free.side }];
    })
    .reverse();
  if (placed.length < named.length) {
    return asList();
  }
  const above = Math.max(1, ...placed.map(({ side }) => -side));
  const below = Math.max(0, ...placed.map(({ side }) => side));
  const y = above * lane + 14;
  const scene = emptyScene(width, y + Math.max(below * lane + 14, 26 * textScale));
  scene.marks.push({
    shape: "line",
    x1: 0,
    x2: width,
    y1: y,
    y2: y,
    stroke: "baseline",
    strokeWidth: 1.5,
  });
  placed.forEach(({ name, when, tone, x, left, side }, row) => {
    const textY = side < 0 ? y + side * lane + 4 * textScale : y + side * lane - 10 * textScale;
    scene.marks.push(
      {
        shape: "line",
        x1: x,
        x2: x,
        y1: y,
        y2: side < 0 ? textY + 22 * textScale : textY - 14 * textScale,
        stroke: tone,
        strokeWidth: 1.5,
      },
      { shape: "circle", cx: x, cy: y, r: 7, fill: tone, stroke: "card", strokeWidth: 2 },
      label(name, left, textY, textScale, { strong: true }),
      label(when, left, textY + 17 * textScale, textScale),
    );
    scene.hits.push({ row, x: x - 12, y: y - 12, width: 24, height: 24 });
  });
  if (placed.every(({ side, left }) => side < 0 || left > 40 * textScale)) {
    scene.marks.push(label("Now", 0, y + 20 * textScale, textScale));
  }
  return scene;
}

const DAY_NAMES = ["Mon", "", "Wed", "", "Fri", "", "Sun"];
const DAY_FADES = [0, 0.35, 0.65, 1];

function daysScene(days: DaysWorkedFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const left = 34 * textScale;
  const top = 20 * textScale;
  const gap = width < NARROW ? 3 : 4;
  const across = (width - left - gap * (days.weeks - 1)) / days.weeks;
  const down = Math.min(28, Math.max(across, labelSize(textScale) * 0.75));
  const scene = emptyScene(width, top + 7 * (down + gap));
  DAY_NAMES.forEach((name, i) => {
    if (name) {
      scene.marks.push(
        label(name, 0, top + i * (down + gap) + down / 2 + 4 * textScale, textScale),
      );
    }
  });
  let row = 0;
  for (const day of days.days) {
    const x = left + day.week * (across + gap);
    const y = top + day.weekday * (down + gap);
    const fade = DAY_FADES[day.level] ?? 1;
    scene.marks.push({
      shape: "rect",
      x,
      y,
      width: across,
      height: down,
      radius: Math.min(5, across / 3),
      // The outline holds a pale day clear of the card (UX A1).
      ...(day.level === 0
        ? { fill: "subtle" }
        : { fill: "series6", fade, stroke: "series6", strokeWidth: 1 }),
    });
    if (day.hours > 0 || day.amount > 0) {
      scene.hits.push({ row, x, y, width: across, height: down });
      row += 1;
    }
  }
  const firsts = days.days.filter(({ date }) => date.endsWith("-01"));
  namesUnder(
    scene,
    firsts.map(({ date }) => monthOnly(date.slice(0, 7))),
    (i) => left + (firsts[i]?.week ?? 0) * (across + gap) + 12 * textScale,
    13 * textScale,
    { left, right: width },
    textScale,
  );
  scene.key.push(
    ...dayLevelNames(days).map((name, level) =>
      level === 0
        ? { label: name, tone: "subtle" as const }
        : { label: name, tone: "series6" as const, fade: DAY_FADES[level] },
    ),
  );
  return scene;
}

function taxScene(tax: TaxStepsFigures, { width, textScale }: SceneRoom): HomeChartScene {
  const top = 34 * textScale;
  const plot = 176;
  const bottom = top + plot;
  const scene = emptyScene(width, bottom + 26 * textScale);
  const x = (income: number): number => (Math.min(income, tax.axisEnd) / tax.axisEnd) * width;
  const y = (rate: number): number =>
    rate === 0
      ? bottom - 4
      : bottom - (rate / Math.max(0.01, tax.highestRate)) * (plot - 26 * textScale);
  const shown = tax.steps.filter(({ from }) => from < tax.axisEnd);
  let widest = { x: 0, width: 0, top: bottom };
  let rateEnd = Number.NEGATIVE_INFINITY;
  const incomeX = x(tax.income);
  shown.forEach((step, row) => {
    const left = x(step.from);
    const right = x(step.to ?? tax.axisEnd);
    const bandTop = y(step.rate);
    const room = Math.max(1, right - left - 2);
    scene.marks.push({
      shape: "rect",
      x: left,
      y: bandTop,
      width: room,
      height: bottom - bandTop,
      radius: 3,
      fill: "series4",
      fade: 0.2,
    });
    const filled = Math.min(right, incomeX) - left;
    if (step.income > 0 && filled > 0) {
      const across = Math.min(room, filled);
      scene.marks.push({
        shape: "rect",
        x: left,
        y: bandTop,
        width: across,
        height: bottom - bandTop,
        radius: 3,
        fill: "series4",
      });
      if (step.rate > 0 && across > widest.width) {
        widest = { x: left, width: across, top: bandTop };
      }
      scene.hits.push({
        row,
        x: left,
        y: bandTop - 20,
        width: across,
        height: bottom - bandTop + 20,
      });
    }
    const rate = `${Math.round(step.rate * 100)}%`;
    const rateWidth = textWidth(rate, textScale, true);
    // Past the end of the rate before it, which can reach over a narrow band.
    const start = Math.max(left + 2, rateEnd);
    // The income line would cross the rate of the band it stands in, so that rate goes past the
    // line, or before it. With room on neither side, the table alone has it.
    const past = incomeX + 6;
    const before = incomeX - rateWidth - 4;
    const crossed = incomeX >= start - 4 && incomeX <= start + rateWidth + 4;
    const at = !crossed ? start : past + rateWidth <= right ? past : before >= left ? before : null;
    if (at !== null && at >= rateEnd && at + rateWidth <= right) {
      scene.marks.push(label(rate, at, bandTop - 8, textScale, { strong: true }));
      rateEnd = at + rateWidth + 4;
    }
  });
  const amount = pounds(tax.tax);
  const middle = widest.x + widest.width / 2;
  if (
    widest.width >=
      Math.max(
        textWidth("Income Tax", textScale, true),
        textWidth(amount, 1, true, bigLabelSize(textScale)),
      ) +
        14 &&
    bottom - widest.top >= 46 * textScale
  ) {
    const centre = (bottom + widest.top) / 2;
    scene.marks.push(
      label(amount, middle, centre - 1, textScale, {
        anchor: "middle",
        strong: true,
        big: true,
        tone: "card",
      }),
      label("Income Tax", middle, centre + 17 * textScale, textScale, {
        anchor: "middle",
        strong: true,
        tone: "card",
      }),
    );
  }
  const mine = `Income ${pounds(tax.income)}`;
  const mineWidth = textWidth(mine, textScale, true);
  const mineX = Math.min(Math.max(mineWidth / 2, incomeX), width - mineWidth / 2);
  scene.marks.push(
    {
      shape: "line",
      x1: incomeX,
      x2: incomeX,
      y1: 20 * textScale,
      y2: bottom,
      stroke: "text",
      strokeWidth: 1.5,
    },
    label(mine, mineX, 14 * textScale, textScale, { anchor: "middle", strong: true }),
    { shape: "line", x1: 0, x2: width, y1: bottom, y2: bottom, stroke: "baseline", strokeWidth: 1 },
  );
  // At a high income the bands crowd together at the start. The highest edge keeps its amount, and
  // an edge that would meet it, £0 included, has none: the table lists every band.
  const starts = shown.map(({ from }) => {
    const across = textWidth(pounds(from), textScale);
    return { from, across, at: Math.max(0, Math.min(x(from) - across / 2, width - across)) };
  });
  const highest = starts.at(-1);
  const edges = starts
    .filter((edge) => edge === highest || edge.at + edge.across + LABEL_GAP <= (highest?.at ?? 0))
    .map(({ from }) => from);
  namesUnder(
    scene,
    edges.map(pounds),
    (i) => x(edges[i] ?? 0),
    bottom + 19 * textScale,
    { left: 0, right: width },
    textScale,
  );
  return scene;
}

function sceneAt(figures: HomeChartFigures, room: SceneRoom): HomeChartScene | null {
  switch (figures.kind) {
    case "empty":
      return null;
    case "pie":
      return pieScene(figures, room);
    case "line":
      return lineScene(figures, room);
    case "bar":
      return barScene(figures, room);
    case "steps":
      return stepsScene(figures, room);
    case "ownAndOwe":
      return ownAndOweScene(figures, room);
    case "blocks":
      return blocksScene(figures, room);
    case "goalMarks":
      return goalScene(figures, room);
    case "thenAndNow":
      return thenAndNowScene(figures, room);
    case "inAndOut":
      return inAndOutScene(figures, room);
    case "datesAhead":
      return datesScene(figures, room);
    case "daysWorked":
      return daysScene(figures, room);
    case "taxSteps":
      return taxScene(figures, room);
    case "paySplit":
      return paySplitScene(figures, room);
    case "billMonths":
      return billScene(figures, room);
    case "debtPath":
      return debtScene(figures, room);
    case "retirementIncome":
      return retirementScene(figures, room);
    case "pensionPath":
      return pensionScene(figures, room);
    case "homePath":
      return homeScene(figures, room);
    case "allowances":
      return allowancesScene(figures, room);
    case "invoiceMonths":
      return invoiceScene(figures, room);
  }
}

/**
 * What a chart draws in the room it has. Null while it has no figures. At large text one amount can
 * be wider than a small phone, so the labels grow only as far as they stay whole. The title, the
 * note, the key and the table keep the person's size.
 */
export function homeChartScene(figures: HomeChartFigures, room: SceneRoom): HomeChartScene | null {
  for (let textScale = room.textScale; textScale > 1; textScale -= 0.1) {
    const scene = sceneAt(figures, { ...room, textScale });
    if (!scene || holdsLabels(scene)) {
      return scene;
    }
  }
  return sceneAt(figures, { ...room, textScale: Math.min(room.textScale, 1) });
}

export type {
  HomeChartScene,
  SceneHit,
  SceneKey,
  SceneMark,
  SceneRoom,
  SceneRow,
  SceneTone,
} from "./scene";

export { sceneHitAt } from "./scene";

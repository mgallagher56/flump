import { z } from "zod";

/**
 * The charts on Home (owner, 24 December 2026). Everyone has a few default charts, drawn with
 * default data, and may hide or reorder them (`homeDefaultCharts` on the profile). Choosing other
 * charts, or what a chart shows, is part of Flump Plus (`homeCharts`). The two are kept apart so
 * that when Plus ends Home goes back to the defaults and the person's own choices are still there
 * if they return. Shared here so the backend, web and phone read one list.
 */
export const HOME_CHART_TYPES = [
  "pie",
  "line",
  "bar",
  "steps",
  "ownAndOwe",
  "blocks",
  "goalMarks",
  "thenAndNow",
  "inAndOut",
  "datesAhead",
  "daysWorked",
  "taxSteps",
  "paySplit",
  "billMonths",
  "debtPath",
  "retirementIncome",
  "pensionPath",
  "homePath",
  "allowances",
  "invoiceMonths",
] as const;
export type HomeChartType = (typeof HOME_CHART_TYPES)[number];

/** The free charts, in their first order. None needs months of history. */
export const DEFAULT_HOME_CHARTS = [
  "pie",
  "blocks",
  "datesAhead",
] as const satisfies ReadonlyArray<HomeChartType>;
export type DefaultHomeChart = (typeof DEFAULT_HOME_CHARTS)[number];

/** The most charts a person can have on Home. */
export const MAX_HOME_CHARTS = 12;

/** The most things one chart can leave out. */
export const MAX_HOME_CHART_LEFT_OUT = 100;

/** What a chart can count, in the order the editor lists it. The first is the default. */
export const HOME_CHART_SOURCES = {
  pie: ["budget", "accounts"],
  line: ["accounts", "netWorth"],
  bar: ["pay", "netWorth"],
  steps: ["netWorth"],
  ownAndOwe: ["accounts"],
  blocks: ["accounts"],
  goalMarks: ["goals"],
  thenAndNow: ["accounts"],
  inAndOut: ["budget"],
  datesAhead: ["dates"],
  daysWorked: ["hours", "earnings"],
  taxSteps: ["thisYear", "lastYear"],
  paySplit: ["pay"],
  billMonths: ["budget"],
  debtPath: ["debts"],
  retirementIncome: ["retirement"],
  pensionPath: ["retirement"],
  homePath: ["mortgage"],
  allowances: ["allowances"],
  invoiceMonths: ["invoices"],
} as const satisfies Readonly<Record<HomeChartType, readonly [string, ...Array<string>]>>;
export type HomeChartSource = (typeof HOME_CHART_SOURCES)[HomeChartType][number];

/** The span that means every month there is. */
export const HOME_CHART_ALL_MONTHS = 0;

/** How many months a chart can cover. The first is the default. A chart of today has none. */
export const HOME_CHART_MONTHS: Readonly<Record<HomeChartType, ReadonlyArray<number>>> = {
  pie: [],
  line: [12, 6, HOME_CHART_ALL_MONTHS],
  bar: [12, 6],
  steps: [12, 6, 3],
  ownAndOwe: [12, 6, HOME_CHART_ALL_MONTHS],
  blocks: [],
  goalMarks: [],
  thenAndNow: [12, 6, 3],
  inAndOut: [12, 6],
  datesAhead: [18, 12, 6],
  daysWorked: [3, 6],
  taxSteps: [],
  paySplit: [],
  billMonths: [],
  debtPath: [],
  retirementIncome: [],
  pensionPath: [],
  homePath: [],
  allowances: [],
  invoiceMonths: [6, 12],
};

export const HOME_CHART_VIEWS = ["chart", "table"] as const;
export type HomeChartView = (typeof HOME_CHART_VIEWS)[number];

export const HOME_CHART_WIDTHS = ["half", "full"] as const;
export type HomeChartWidth = (typeof HOME_CHART_WIDTHS)[number];

const isOneOf = <T>(list: ReadonlyArray<T>, value: unknown): value is T =>
  list.some((item) => item === value);

export const isHomeChartType = (value: unknown): value is HomeChartType =>
  isOneOf(HOME_CHART_TYPES, value);

export const isDefaultHomeChart = (value: unknown): value is DefaultHomeChart =>
  isOneOf(DEFAULT_HOME_CHARTS, value);

/**
 * One chart. `leftOut` names what the person took out of it (a group such as `mortgage`, or an
 * account's id), so an account added later is counted until they leave it out. `months` is null for
 * a chart of today. The keys are strict and `leftOut` holds keys and ids only: no name or amount.
 */
export const HomeChart = z
  .strictObject({
    id: z.string().regex(/^[A-Za-z0-9-]{1,36}$/),
    type: z.enum(HOME_CHART_TYPES),
    source: z.string().min(1).max(32),
    leftOut: z.array(z.string().regex(/^[A-Za-z0-9:_-]{1,64}$/)).max(MAX_HOME_CHART_LEFT_OUT),
    months: z.number().int().nullable(),
    view: z.enum(HOME_CHART_VIEWS),
    width: z.enum(HOME_CHART_WIDTHS),
  })
  .refine((chart) => isOneOf<string>(HOME_CHART_SOURCES[chart.type], chart.source), {
    message: "This chart cannot count that.",
    path: ["source"],
  })
  .refine(
    ({ type, months }) =>
      HOME_CHART_MONTHS[type].length === 0
        ? months === null
        : isOneOf(HOME_CHART_MONTHS[type], months),
    { message: "This chart cannot cover that many months.", path: ["months"] },
  )
  .refine((chart) => new Set(chart.leftOut).size === chart.leftOut.length, {
    message: "Each thing may be left out once.",
    path: ["leftOut"],
  });
export type HomeChart = z.infer<typeof HomeChart>;

/** The person's own charts, in order. */
export const HomeChartList = z
  .array(HomeChart)
  .max(MAX_HOME_CHARTS)
  .refine((charts) => new Set(charts.map(({ id }) => id)).size === charts.length, {
    message: "Each chart needs its own id.",
  });

/** The default charts that show, in order. */
export const DefaultHomeChartList = z
  .array(z.enum(DEFAULT_HOME_CHARTS))
  .refine((keys) => new Set(keys).size === keys.length, { message: "Each chart may appear once." });

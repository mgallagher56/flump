import { isAreaOpen } from "./home-area-access.js";
import type { HomeAreaAccess, HomeAreaRule } from "./home-area-access.js";
import {
  DEFAULT_HOME_CHARTS,
  HOME_CHART_MONTHS,
  HOME_CHART_SOURCES,
  HOME_CHART_TYPES,
  HomeChart,
  isDefaultHomeChart,
  isHomeChartType,
  MAX_HOME_CHARTS,
} from "./home-charts.js";
import type { DefaultHomeChart, HomeChartType } from "./home-charts.js";

/*
 * What the apps do with the saved charts. Kept apart from the saved shapes in `home-charts.ts`,
 * which the profile needs on every page, so that only the charts themselves load this.
 */

/**
 * Left out until the person counts them: a home and its mortgage are so much larger than the rest
 * that nothing else could be read beside them.
 */
const NO_HOME = ["property", "mortgages"];
const DEFAULT_LEFT_OUT: Partial<Record<HomeChartType, ReadonlyArray<string>>> = {
  line: NO_HOME,
  ownAndOwe: NO_HOME,
  thenAndNow: NO_HOME,
};

const FULL_WIDTH: ReadonlySet<HomeChartType> = new Set(["datesAhead"]);

/** The area behind each chart that has one of its own to open. */
const CHART_AREA: Partial<Record<HomeChartType, HomeAreaRule>> = {
  paySplit: { area: "pay", ukOnly: true },
  billMonths: { area: "yearlyBills" },
  debtPath: { area: "debt", onWith: "debt" },
  retirementIncome: { area: "retirement", onWith: "retirement" },
  pensionPath: { area: "retirement", onWith: "retirement" },
  homePath: { area: "mortgage", onWith: "mortgage" },
  allowances: { area: "allowances" },
  invoiceMonths: { area: "workLog", onWith: "invoicing" },
};

/** The charts whose area is closed to this person, or turned off by them. */
export const closedHomeCharts = (access: HomeAreaAccess): Array<HomeChartType> =>
  HOME_CHART_TYPES.filter((type) => {
    const rule = CHART_AREA[type];
    return rule !== undefined && !isAreaOpen(rule, access);
  });

/** A new chart of a type, with its default data. */
export const newHomeChart = (type: HomeChartType, id: string): HomeChart => ({
  id,
  type,
  source: HOME_CHART_SOURCES[type][0],
  leftOut: [...(DEFAULT_LEFT_OUT[type] ?? [])],
  months: HOME_CHART_MONTHS[type][0] ?? null,
  view: "chart",
  width: FULL_WIDTH.has(type) ? "full" : "half",
});

/** A saved chart of a kind this version does not know, unlike a broken one of a kind it does. */
const isLaterKind = (saved: unknown): boolean =>
  typeof saved === "object" &&
  saved !== null &&
  "type" in saved &&
  typeof saved.type === "string" &&
  !isHomeChartType(saved.type);

/**
 * The person's own list once they change it. Kinds this version does not know, added by a newer one,
 * are not drawn, so each is put back after the chart it followed, or last if that chart has gone.
 */
export function withUnknownCharts(
  saved: ReadonlyArray<unknown> | null | undefined,
  next: ReadonlyArray<HomeChart>,
): Array<unknown> {
  const first: Array<unknown> = [];
  const following = new Map<string, Array<unknown>>();
  let run = first;
  for (const entry of saved ?? []) {
    const known = HomeChart.safeParse(entry);
    if (known.success) {
      run = [];
      following.set(known.data.id, run);
    } else if (isLaterKind(entry)) {
      run.push(entry);
    }
  }
  const kept = new Set(next.map(({ id }) => id));
  return [
    ...first,
    ...next.flatMap((chart) => [chart, ...(following.get(chart.id) ?? [])]),
    ...[...following].flatMap(([id, entries]) => (kept.has(id) ? [] : entries)),
  ];
}

/** A default chart as everyone gets it: moving it or taking it off changes no choice of its own. */
export const isPlainDefault = (chart: HomeChart): boolean =>
  isDefaultHomeChart(chart.type) &&
  JSON.stringify(chart) === JSON.stringify(newHomeChart(chart.type, chart.type));

/**
 * The charts to draw. `canCustomise` is whether the person may use their own (Flump Plus, or Plus
 * not yet enforced). Without it, or with none of their own, they get the default charts they have
 * not hidden. A saved chart or key this version does not know is left out.
 */
export function resolveHomeCharts(
  profile: {
    homeCharts?: ReadonlyArray<unknown> | null;
    homeDefaultCharts?: ReadonlyArray<string> | null;
  },
  canCustomise: boolean,
): Array<HomeChart> {
  if (canCustomise && profile.homeCharts) {
    return profile.homeCharts.flatMap((saved) => {
      const chart = HomeChart.safeParse(saved);
      return chart.success ? [chart.data] : [];
    });
  }
  return (profile.homeDefaultCharts ?? DEFAULT_HOME_CHARTS)
    .filter(isDefaultHomeChart)
    .map((type) => newHomeChart(type, type));
}

/** The two saved lists: which default charts show, and the person's own charts (Flump Plus). */
export interface SavedHomeCharts {
  homeDefaultCharts?: Array<string> | null;
  homeCharts?: ReadonlyArray<unknown> | null;
}

/**
 * The ids of every chart the person still has, drawn by this version and for their plan or not: a
 * kind added by a newer version, or their own charts while Flump Plus has lapsed.
 */
export const savedChartIds = ({
  homeCharts,
  homeDefaultCharts,
}: SavedHomeCharts): Array<string> => [
  ...(homeCharts ?? []).flatMap((saved) =>
    typeof saved === "object" && saved !== null && "id" in saved && typeof saved.id === "string"
      ? [saved.id]
      : [],
  ),
  ...(homeDefaultCharts ?? DEFAULT_HOME_CHARTS),
];

/** What a change to the charts saves: only the list that changed. */
export interface HomeChartsChange {
  homeDefaultCharts?: Array<DefaultHomeChart> | null;
  homeCharts?: Array<unknown> | null;
}

/**
 * The charts on Home and what each change to them saves. Which defaults show, and their order, is
 * everyone's to change. Adding or changing a chart (Flump Plus) turns the defaults the person sees
 * into a list of their own.
 */
export function homeChartChoices(
  saved: SavedHomeCharts,
  canCustomise: boolean,
  /** Whether a default chart has anything to draw: one with nothing is not shown. */
  hasFigures: (chart: HomeChart) => boolean,
) {
  const own = canCustomise && Boolean(saved.homeCharts);
  const charts = resolveHomeCharts(saved, canCustomise).filter((chart) => own || hasFigures(chart));

  const listed = (
    next: ReadonlyArray<HomeChart>,
    order?: ReadonlyArray<string>,
  ): HomeChartsChange => {
    if (own || !next.every(isPlainDefault)) {
      return { homeCharts: withUnknownCharts(saved.homeCharts, next) };
    }
    const shown = next.flatMap(({ type }) => (isDefaultHomeChart(type) ? [type] : []));
    // A default with nothing to draw yet was never taken off, so it stays, and in its own place.
    const waiting = resolveHomeCharts(saved, false).flatMap((chart) =>
      isDefaultHomeChart(chart.type) && !shown.includes(chart.type) && !hasFigures(chart)
        ? [chart.type]
        : [],
    );
    if (order) {
      const place = (type: string) => (order.includes(type) ? order.indexOf(type) : order.length);
      return {
        homeDefaultCharts: [...shown, ...waiting].sort((a, b) => place(a) - place(b)),
      };
    }
    const left = [...shown];
    const inPlace = resolveHomeCharts(saved, false).flatMap(({ type }) => {
      if (!isDefaultHomeChart(type)) {
        return [];
      }
      if (waiting.includes(type)) {
        return [type];
      }
      return shown.includes(type) ? left.splice(0, 1) : [];
    });
    return { homeDefaultCharts: [...inPlace, ...left] };
  };

  const onHome = charts.map(({ type }) => type);
  return {
    charts,
    onHome,
    isFull: (own ? withUnknownCharts(saved.homeCharts, charts) : charts).length >= MAX_HOME_CHARTS,
    /** The person took off every chart with something to draw, so there is one to bring back. */
    isEmptied:
      charts.length === 0 &&
      (own ||
        (Array.isArray(saved.homeDefaultCharts) &&
          DEFAULT_HOME_CHARTS.some(
            (type) =>
              !saved.homeDefaultCharts?.includes(type) && hasFigures(newHomeChart(type, type)),
          ))),
    /** Any kind with Flump Plus, else a default the person took off. */
    canAdd: (type: HomeChartType): boolean =>
      canCustomise ||
      (isDefaultHomeChart(type) && !onHome.includes(type) && hasFigures(newHomeChart(type, type))),
    add: (chart: HomeChart) => listed([...charts, chart]),
    /** Puts it back at the end when it was taken off elsewhere while it was being changed. */
    change: (chart: HomeChart) =>
      listed(
        charts.some(({ id }) => id === chart.id)
          ? charts.map((c) => (c.id === chart.id ? chart : c))
          : [...charts, chart],
      ),
    takeOff: (id: string) => listed(charts.filter((c) => c.id !== id)),
    move: (id: string, offset: -1 | 1) => {
      const from = charts.findIndex((c) => c.id === id);
      const next = [...charts];
      const [moved] = from < 0 ? [] : next.splice(from, 1);
      if (moved) {
        next.splice(from + offset, 0, moved);
      }
      return listed(next);
    },
    /** The charts in the order of these ids. One that is not named goes at the end. */
    arrange: (ids: ReadonlyArray<string>) => {
      const place = ({ id }: HomeChart) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
      return listed(
        [...charts].sort((a, b) => place(a) - place(b)),
        ids,
      );
    },
    bringBack: (): HomeChartsChange =>
      canCustomise ? { homeCharts: null, homeDefaultCharts: null } : { homeDefaultCharts: null },
  };
}

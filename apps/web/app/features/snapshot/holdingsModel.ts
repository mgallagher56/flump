import type {
  DebtsOverTime,
  HeldGroup,
  HoldingsChartGroups,
  HoldingsOverTime,
  OwedGroup,
} from "@flump/finance-engine";
import { holdingsRestAmount } from "@flump/finance-engine";
import type { ChartColorRole } from "@repo/ui";
import { formatMonthTick } from "@repo/ui";
import { formatMonth } from "./snapshotModel";
import type { MonthKey } from "./snapshotModel";

/**
 * Where your money is held, and what you owe, over time (E30 v2). The figures come from
 * `selectHoldingsOverTime` and `selectDebtsOverTime` in `@flump/finance-engine`; this file only
 * words them and shapes the chart rows. Saved data only.
 */

export const HOLDINGS_COPY = {
  title: "Where your money is held over time",
  description: "What you own each month, split by the kind of account it is in.",
  chartTitle: "What you own by month",
  tableCaption: "What you own by month and group",
  /** Read after "Show data", so the button names its chart. */
  dataName: "what you own by month",
  rest: "Everything else",
} as const;

export const DEBTS_COPY = {
  title: "Debts over time",
  description: "What you owe each month, split by the kind of debt.",
  chartTitle: "What you owe by month",
  tableCaption: "What you owe by month",
  /** Read after "Show data", so the button names its chart. */
  dataName: "what you owe by month",
} as const;

export const HELD_GROUP_LABELS: Record<HeldGroup, string> = {
  cash: "Cash",
  savings: "Savings",
  investments: "Investments",
  pensions: "Pensions",
  property: "Property",
  other: "Other",
};

/** A group as it reads inside a sentence: "the largest share in pensions". */
const HELD_GROUP_WORDS: Record<HeldGroup, string> = {
  cash: "cash",
  savings: "savings",
  investments: "investments",
  pensions: "pensions",
  property: "property",
  other: "other accounts",
};

export const OWED_GROUP_LABELS: Record<OwedGroup, string> = {
  debts: "Debts",
  mortgages: "Mortgages",
  studentLoans: "Student loans",
};

/**
 * One fixed colour per group (STYLE-GUIDE CH2: a colour names the thing), the same on a phone and
 * a wide screen and in both charts: savings in `wealth`, pensions in `series6`, property in
 * `primary` (as its mortgage is in the debts chart), investments in olive gold. The folded
 * "Everything else" is grey; it always holds "other" when drawn, so the two are never on screen
 * together and grey always means the rest.
 *
 * The violet and rose series are for orb-like elements only (MC1) and apricot is what you owe, so
 * four colours serve five named groups. Cash shares olive gold with investments, and only when
 * both are drawn does cash take the colour of a group that is not drawn (`CASH_SPARE_COLOURS`), so
 * two series never share a colour in one chart. Every segment is also named in words (C3, C4).
 */
const HELD_COLOURS: Record<HeldGroup, ChartColorRole> = {
  cash: "series7",
  savings: "wealth",
  investments: "series7",
  pensions: "series6",
  property: "primary",
  other: "series8",
};

/** Cash's colour when investments are drawn too: the first one no drawn group has. */
const CASH_SPARE_COLOURS: ReadonlyArray<ChartColorRole> = ["primary", "wealth", "series6"];

/** A group's colour among the groups drawn with it (see `HELD_COLOURS`). */
function heldColour(group: HeldGroup, shown: ReadonlyArray<HeldGroup>): ChartColorRole {
  if (group !== "cash" || !shown.includes("investments")) {
    return HELD_COLOURS[group];
  }
  const used = new Set(shown.flatMap((g) => (g === "cash" ? [] : [HELD_COLOURS[g]])));
  // At most 4 series are drawn, so at most 3 groups besides cash: one spare is always free.
  return CASH_SPARE_COLOURS.find((c) => !used.has(c)) ?? HELD_COLOURS.cash;
}
const REST_COLOUR: ChartColorRole = "series8";

/**
 * What you owe, in fixed colours: debts in `debt` and mortgages in `primary` (section 10), student
 * loans in sky (`series6`).
 */
const OWED_COLOURS: Record<OwedGroup, ChartColorRole> = {
  debts: "debt",
  mortgages: "primary",
  studentLoans: "series6",
};

/** Direct labels name up to 3 series (UX C3); a legend names 4. */
const DIRECT_LABEL_MAX_SERIES = 3;

/**
 * Whether a stacked chart needs a legend: with 4 series (UX C3), or when a drawn series has no
 * segment in the last month, so the end labels could not name it.
 */
export const needsLegend = (
  series: ReadonlyArray<Pick<StackedSeries, "key">>,
  rows: ReadonlyArray<Pick<StackedMonthRow, "values">>,
): boolean => {
  const last = rows.at(-1);
  return (
    series.length > DIRECT_LABEL_MAX_SERIES || series.some((s) => !((last?.values[s.key] ?? 0) > 0))
  );
};

/** The key a chart and its rows use for the folded series. */
const REST_KEY = "rest";

export interface StackedSeries {
  key: string;
  name: string;
  color: ChartColorRole;
}

/** One month in a stacked bar chart: its axis label, whether it is carried, and each series. */
export interface StackedMonthRow {
  month: MonthKey;
  label: string;
  carried: boolean;
  values: Record<string, number>;
}

const shortMonth = (month: MonthKey): string => formatMonthTick(month, "2-digit");

/** The series a chart of what you own draws, in stack order, with "Everything else" last. */
export function holdingsSeries(groups: HoldingsChartGroups): Array<StackedSeries> {
  const shown = groups.shown.map((g) => ({
    key: g,
    name: HELD_GROUP_LABELS[g],
    color: heldColour(g, groups.shown),
  }));
  return groups.rest.length > 0
    ? [...shown, { key: REST_KEY, name: HOLDINGS_COPY.rest, color: REST_COLOUR }]
    : shown;
}

export function holdingsRows(
  holdings: HoldingsOverTime,
  groups: HoldingsChartGroups,
): Array<StackedMonthRow> {
  return holdings.months.map((m) => {
    const values: Record<string, number> = {};
    for (const g of groups.shown) {
      values[g] = m.amounts[g];
    }
    if (groups.rest.length > 0) {
      values[REST_KEY] = holdingsRestAmount(m, groups.rest);
    }
    return { month: m.month, label: shortMonth(m.month), carried: m.carried, values };
  });
}

export function debtsSeries(debts: DebtsOverTime): Array<StackedSeries> {
  return debts.groups.map((g) => ({ key: g, name: OWED_GROUP_LABELS[g], color: OWED_COLOURS[g] }));
}

export function debtsRows(debts: DebtsOverTime): Array<StackedMonthRow> {
  return debts.months.map((m) => {
    const values: Record<string, number> = {};
    for (const g of debts.groups) {
      values[g] = m.amounts[g];
    }
    return { month: m.month, label: shortMonth(m.month), carried: m.carried, values };
  });
}

/** "Recorded" or "Carried forward", as the net worth table's Source column says. */
export const monthSource = (m: { carried: boolean }): string =>
  m.carried ? "Carried forward" : "Recorded";

/**
 * How the chart marks months with no check-in, in words (never the dash alone): earlier carried
 * months once, and a carried end month as this month's saved balances, as the net worth chart says.
 * A month counts as recorded when any account has a row (the net worth chart's rule), so when this
 * month is recorded but some of its figures are saved balances, one sentence says so.
 */
export function carriedSentences(
  months: ReadonlyArray<{ month: MonthKey; carried: boolean; someCarried?: boolean }>,
  currentMonth: MonthKey,
): Array<string> {
  const end = months.at(-1);
  const endIsCurrent = end?.month === currentMonth;
  const endCarried = endIsCurrent && end.carried;
  const endPartly = endIsCurrent && !end.carried && end.someCarried === true;
  const earlier = months.slice(0, endCarried ? -1 : undefined).some((m) => m.carried);
  return [
    earlier ? "Months with no check-in show as dashed bars." : "",
    endCarried ? "The dashed end is this month's saved balances, not yet recorded." : "",
    endPartly ? "This month's bar includes saved balances, not yet recorded." : "",
  ].filter(Boolean);
}

const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 0 });

/** "60%". A share of a £0 total reads "0%", as every amount in it is £0 too. */
export const formatShare = (share: number | null): string => percent.format(share ?? 0);

/**
 * The chart summary (P10.1): the largest share, "The largest share is in pensions (60%).", then
 * how carried months show. The latest total is not repeated here: it sits on its own line under
 * the chart, beside its working (`holdingsTotalLabel`), so the page keeps to its figure budget. A
 * fact, never a judgement.
 */
export function holdingsSummary(holdings: HoldingsOverTime, currentMonth: MonthKey): string {
  const { latest, largest } = holdings;
  if (!latest) {
    return "";
  }
  const share = largest ? latest.shares[largest] : null;
  const lead =
    largest && share !== null
      ? `The largest share is in ${HELD_GROUP_WORDS[largest]} (${formatShare(share)}).`
      : "What you own by group, month by month.";
  return [lead, ...carriedSentences(holdings.months, currentMonth)].join(" ");
}

/**
 * The debt summary, worded the same whichever way the total moved (advice policy R1, E30 D6):
 * "What you owe changed by £2,500 since May 2026." (the engine's `change`, unsigned) then how
 * carried months show. The latest total sits on its own line under the chart, beside its working
 * (`debtsTotalLabel`).
 */
export function debtsSummary(
  debts: DebtsOverTime,
  currentMonth: MonthKey,
  format: (value: number) => string,
): string {
  const { first, change } = debts;
  if (!first) {
    return "";
  }
  const lead =
    change === null
      ? "What you owe by kind, month by month."
      : `What you owe changed by ${format(Math.abs(change))} since ${formatMonth(first.month)}.`;
  return [lead, ...carriedSentences(debts.months, currentMonth)].join(" ");
}

/** The total line's label for the latest total: "What you own in November 2026:". */
export const holdingsTotalLabel = (month: MonthKey): string =>
  `What you own in ${formatMonth(month)}:`;

/** The total line's label for the latest total: "What you owe in November 2026:". */
export const debtsTotalLabel = (month: MonthKey): string =>
  `What you owe in ${formatMonth(month)}:`;

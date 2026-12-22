import {
  carriedSentences,
  DEBTS,
  debtsSummary,
  debtsTotalLabel,
  formatShare,
  HELD_GROUP_LABELS,
  HOLDINGS,
  holdingsSummary,
  holdingsTotalLabel,
  monthSource,
  OWED_GROUP_LABELS,
} from "@flump/copy/historyOverTime";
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
import type { MonthKey } from "./snapshotModel";

/**
 * Where your money is held, and what you owe, over time (E30 v2). The figures come from
 * `selectHoldingsOverTime` and `selectDebtsOverTime` in `@flump/finance-engine`; this file only
 * words them and shapes the chart rows. Saved data only.
 */

export const HOLDINGS_COPY = HOLDINGS;
export const DEBTS_COPY = DEBTS;
export { HELD_GROUP_LABELS, OWED_GROUP_LABELS };

/**
 * One fixed colour per group (STYLE-GUIDE CH2: a colour names the thing), the same on a phone and
 * a wide screen and in both charts: savings in `wealth`, pensions in `series6`, property in
 * `primary` (as its mortgage is in the debts chart), investments in olive gold. The folded
 * "Everything else" is grey; it always holds "other" when drawn, so the two are never on screen
 * together and grey always means the rest.
 *
 * Cash is violet (`series4`), the one chart series allowed outside orb-like elements for this
 * chart (MC1 allow-list, owner, 4 Dec 2026), so each named group keeps its own colour wherever it is
 * drawn. Apricot stays for what you owe. Every segment is also named in words (C3, C4).
 */
const HELD_COLOURS: Record<HeldGroup, ChartColorRole> = {
  cash: "series4",
  savings: "wealth",
  investments: "series7",
  pensions: "series6",
  property: "primary",
  other: "series8",
};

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
    color: HELD_COLOURS[g],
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

export {
  carriedSentences,
  debtsSummary,
  debtsTotalLabel,
  formatShare,
  holdingsSummary,
  holdingsTotalLabel,
  monthSource,
};

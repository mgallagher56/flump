import { formatMonth, pounds } from "@flump/copy/accounts";
import {
  chartKeyLabel,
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
/**
 * The stacked bars of net worth history's over-time sections (E30 v2 on the phone), shaped as web's
 * `holdingsModel` shapes them: one fixed colour per group, at most 3 series on a phone with the rest
 * as "Everything else", and one row per month. The amounts come from the engine's
 * `selectHoldingsOverTime`, `selectDebtsOverTime`, `selectHoldingsChartGroups` and
 * `holdingsRestAmount`; this file picks colours and keys and adds nothing.
 */
import { holdingsRestAmount, selectHoldingsChartGroups } from "@flump/finance-engine/net-worth";
import type {
  DebtsOverTime,
  HeldGroup,
  HoldingsOverTime,
  OwedGroup,
} from "@flump/finance-engine/net-worth";
import type { ColorKey } from "@flump/tokens/native";
import type { OverTimeSectionProps } from "../../components/OverTimeSection/OverTimeSection";
import { GROUP_TILE } from "./accountTiles";

/**
 * Web's Layers glyph is not in the app's shapes, so the sections take the Accounts list's own
 * tiles for what you own (wallet) and owe (web's CreditCard, apricot for debt, never rose).
 */
const HOLDINGS_TILE = GROUP_TILE.own;
const DEBTS_TILE = GROUP_TILE.owe;

/** At most 3 series on a phone (UX C3, web's `HOLDINGS_MAX_SERIES.phone`). */
const PHONE_MAX_SERIES = 3;

/**
 * Web's fixed colours (STYLE-GUIDE CH2: a colour names the thing): cash violet (`series4`, on the
 * MC1 allow-list for this chart, owner 4 Dec 2026), savings `wealth`, investments olive gold,
 * pensions sky, property `primary`, and the folded "Everything else" grey.
 */
const HELD_COLOURS: Record<HeldGroup, ColorKey> = {
  cash: "chart.series4",
  savings: "chart.wealth",
  investments: "chart.series7",
  pensions: "chart.series6",
  property: "chart.primary",
  other: "chart.series8",
};

const REST_COLOUR: ColorKey = "chart.series8";

/** What you owe: debts apricot, mortgages `primary` (as their property), student loans sky. */
const OWED_COLOURS: Record<OwedGroup, ColorKey> = {
  debts: "chart.debt",
  mortgages: "chart.primary",
  studentLoans: "chart.series6",
};

const REST_KEY = "rest";

interface StackedSeries {
  key: string;
  name: string;
  color: ColorKey;
}

/** One month's bar: whether it is carried, and each series' amount. */
interface StackedMonth {
  month: string;
  carried: boolean;
  values: Record<string, number>;
}

export interface StackedChart {
  series: Array<StackedSeries>;
  months: Array<StackedMonth>;
}

/** What you own as a phone draws it: up to 3 series, "Everything else" last. */
function holdingsChart(holdings: HoldingsOverTime): StackedChart {
  const groups = selectHoldingsChartGroups(holdings, PHONE_MAX_SERIES);
  const folded = groups.rest.length > 0;
  const series: Array<StackedSeries> = groups.shown.map((g) => ({
    key: g,
    name: HELD_GROUP_LABELS[g],
    color: HELD_COLOURS[g],
  }));
  if (folded) {
    series.push({ key: REST_KEY, name: HOLDINGS.rest, color: REST_COLOUR });
  }
  const months = holdings.months.map((m) => {
    const values: Record<string, number> = {};
    for (const g of groups.shown) {
      values[g] = m.amounts[g];
    }
    if (folded) {
      values[REST_KEY] = holdingsRestAmount(m, groups.rest);
    }
    return { month: m.month, carried: m.carried, values };
  });
  return { series, months };
}

/** What you owe, every group drawn (at most 3). */
function debtsChart(debts: DebtsOverTime): StackedChart {
  return {
    series: debts.groups.map((g) => ({
      key: g,
      name: OWED_GROUP_LABELS[g],
      color: OWED_COLOURS[g],
    })),
    months: debts.months.map((m) => {
      const values: Record<string, number> = {};
      for (const g of debts.groups) {
        values[g] = m.amounts[g];
      }
      return { month: m.month, carried: m.carried, values };
    }),
  };
}

/** The props both over-time sections share, built from the engine's figures and web's words. */
type SectionModel = Omit<OverTimeSectionProps, "testID">;

/** "Where your money is held over time", as web's `HoldingsOverTimeSection`. */
export function holdingsSection(holdings: HoldingsOverTime, currentMonth: string): SectionModel {
  return {
    title: HOLDINGS.title,
    description: HOLDINGS.description,
    tile: HOLDINGS_TILE,
    chart: holdingsChart(holdings),
    chartTitle: HOLDINGS.chartTitle,
    summary: holdingsSummary(holdings, currentMonth),
    keyLabel: chartKeyLabel(HOLDINGS.total),
    total:
      holdings.working && holdings.latest
        ? {
            label: holdingsTotalLabel(holdings.latest.month),
            figure: pounds(holdings.latest.total),
            working: holdings.working,
          }
        : null,
    tableCaption: HOLDINGS.tableCaption,
    months: holdings.months.map((m) => ({
      month: m.month,
      caption: `${formatMonth(m.month)}, ${monthSource(m)}`,
      rows: holdings.groups.map((g) => ({
        id: g,
        label: HELD_GROUP_LABELS[g],
        figure: pounds(m.amounts[g]),
        note: formatShare(m.shares[g]),
      })),
      total: { label: HOLDINGS.total, figure: pounds(m.total) },
    })),
  };
}

/** "Debts over time", as web's `DebtsOverTimeSection`. */
export function debtsSection(debts: DebtsOverTime, currentMonth: string): SectionModel {
  return {
    title: DEBTS.title,
    description: DEBTS.description,
    tile: DEBTS_TILE,
    chart: debtsChart(debts),
    chartTitle: DEBTS.chartTitle,
    summary: debtsSummary(debts, currentMonth),
    keyLabel: chartKeyLabel(DEBTS.total),
    total:
      debts.working && debts.last
        ? {
            label: debtsTotalLabel(debts.last.month),
            figure: pounds(debts.last.total),
            working: debts.working,
          }
        : null,
    tableCaption: DEBTS.tableCaption,
    months: debts.months.map((m) => ({
      month: m.month,
      caption: `${formatMonth(m.month)}, ${monthSource(m)}`,
      rows: debts.groups.map((g) => ({
        id: g,
        label: OWED_GROUP_LABELS[g],
        figure: pounds(m.amounts[g]),
      })),
      total: { label: DEBTS.total, figure: pounds(m.total) },
    })),
  };
}

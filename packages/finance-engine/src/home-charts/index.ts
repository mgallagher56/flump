/**
 * The figures behind the charts on Home, on their own entry (`@flump/finance-engine/home-charts`) so
 * web and phone load them after the page. Each chart is worked out from saved figures through the
 * selectors the other pages use, so a chart never disagrees with the page it comes from.
 */
import {
  selectAccountsPie,
  selectBlocks,
  selectLine,
  selectOwnAndOwe,
  selectSteps,
  selectThenAndNow,
} from "./accounts.js";
import { selectBars } from "./bars.js";
import { selectBudgetPie, selectInAndOut } from "./budget.js";
import { selectDatesAhead } from "./dates.js";
import { selectGoalMarks } from "./goals.js";
import { selectInvoiceSpan } from "./invoice-months.js";
import { selectTaxSteps } from "./tax-steps.js";
import { emptyChart } from "./types.js";
import type { HomeChartChoice, HomeChartEmpty } from "./types.js";
import { selectDaysWorked } from "./work.js";
import type { HomeChartData, WorkedOutCharts } from "./worked-out.js";

export type { AllowanceKey, AllowancesFigures } from "./allowances-used.js";
export type { BillMonth, BillMonthsFigures } from "./bill-months.js";
export type { HomeChartRows } from "./data.js";
export type { DebtPathFigures } from "./debt-path.js";
export type { HomePathFigures } from "./home-path.js";
export type { InvoiceMonth, InvoiceMonthsFigures } from "./invoice-months.js";
export type { PaySplitFigures } from "./pay-split.js";
export type {
  PensionPathFigures,
  RetirementIncomeFigures,
  RetirementIncomeSource,
} from "./retirement.js";
export {
  homeChartData,
  homeChartDataInFull,
  type EveryHomeChartRow,
  type HomeChartData,
} from "./worked-out.js";
export type {
  AssetBlock,
  BlocksFigures,
  ChartLine,
  LineFigures,
  MovedStep,
  OwnAndOweFigures,
  PieFigures,
  PieSlice,
  StepsFigures,
  ThenAndNowFigures,
  ThenAndNowPair,
} from "./accounts.js";
export type { BarFigures, MonthBar } from "./bars.js";
export type { BudgetPieKey, InAndOutFigures, InAndOutMonth } from "./budget.js";
export type { DateAhead, DateAheadKind, DatesAheadFigures } from "./dates.js";
export type { GoalColumn, GoalMark, GoalMarksFigures } from "./goals.js";
export type { HomeChartGroup } from "./groups.js";
export { isPartCounted, togglePart } from "./left-out.js";
export type { TaxStep, TaxStepsFigures } from "./tax-steps.js";
export type {
  HomeChartChoice,
  HomeChartEmpty,
  HomeChartNeed,
  HomeChartPart,
  HomeChartWorkDay,
} from "./types.js";
export type { DaysWorkedFigures, WorkedDay } from "./work.js";

/** A chart that came ready to draw with the saved figures. */
const ready =
  <Kind extends keyof WorkedOutCharts>(kind: Kind) =>
  (_: HomeChartChoice, { workedOut }: HomeChartData): WorkedOutCharts[Kind] | HomeChartEmpty =>
    workedOut?.[kind] ?? emptyChart("notRead");

const SELECTORS = {
  pie: (choice: HomeChartChoice, data: HomeChartData) =>
    choice.source === "accounts" ? selectAccountsPie(choice, data) : selectBudgetPie(choice, data),
  line: selectLine,
  bar: selectBars,
  steps: selectSteps,
  ownAndOwe: selectOwnAndOwe,
  blocks: selectBlocks,
  goalMarks: selectGoalMarks,
  thenAndNow: selectThenAndNow,
  inAndOut: selectInAndOut,
  datesAhead: selectDatesAhead,
  daysWorked: selectDaysWorked,
  taxSteps: selectTaxSteps,
  paySplit: ready("paySplit"),
  billMonths: ready("billMonths"),
  debtPath: ready("debtPath"),
  retirementIncome: ready("retirementIncome"),
  pensionPath: ready("pensionPath"),
  homePath: ready("homePath"),
  allowances: ready("allowances"),
  invoiceMonths: (choice: HomeChartChoice, data: HomeChartData) =>
    selectInvoiceSpan(choice, ready("invoiceMonths")(choice, data)),
};

export type HomeChartKind = keyof typeof SELECTORS;
export type HomeChartFigures = ReturnType<(typeof SELECTORS)[HomeChartKind]>;

const isWorkedOut = (type: string, charts: object): type is keyof WorkedOutCharts =>
  Object.hasOwn(charts, type);

/** The chart's area is closed to the person or turned off by them, so it is not offered. */
export function isChartClosed(type: HomeChartKind, { workedOut }: HomeChartData): boolean {
  const figures = workedOut && isWorkedOut(type, workedOut) ? workedOut[type] : null;
  return figures?.kind === "empty" && figures.need === "closed";
}

/** What one chart draws, or what is missing before it can be drawn. */
export const selectHomeChart = (
  chart: HomeChartChoice & { type: HomeChartKind },
  data: HomeChartData,
): HomeChartFigures => SELECTORS[chart.type](chart, data);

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
import { selectTaxSteps } from "./tax-steps.js";
import type { HomeChartChoice, HomeChartData } from "./types.js";
import { selectDaysWorked } from "./work.js";

export { homeChartData, type HomeChartRows } from "./data.js";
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
  HomeChartData,
  HomeChartEmpty,
  HomeChartNeed,
  HomeChartPart,
  HomeChartWorkDay,
} from "./types.js";
export type { DaysWorkedFigures, WorkedDay } from "./work.js";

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
};

export type HomeChartKind = keyof typeof SELECTORS;
export type HomeChartFigures = ReturnType<(typeof SELECTORS)[HomeChartKind]>;

/** What one chart draws, or what is missing before it can be drawn. */
export const selectHomeChart = (
  chart: HomeChartChoice & { type: HomeChartKind },
  data: HomeChartData,
): HomeChartFigures => SELECTORS[chart.type](chart, data);

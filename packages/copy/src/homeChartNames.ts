/**
 * The names of the charts on Home, in a file of their own so that the Flump Plus page, which lists
 * them, does not load the rest of the charts' words.
 */
import type { HomeChartType } from "@flump/api-contract";

export const HOME_CHART_NAMES: Readonly<Record<HomeChartType, { name: string; hint: string }>> = {
  pie: { name: "Pie", hint: "Splits a total into its parts" },
  line: { name: "Line", hint: "Follows amounts over time" },
  bar: { name: "Bar", hint: "Compares months side by side" },
  steps: { name: "What moved it", hint: "Shows what changed your net worth" },
  ownAndOwe: { name: "Own and owe", hint: "Compares both sides each month" },
  blocks: { name: "Blocks", hint: "Shows where your money sits" },
  goalMarks: { name: "Goal marks", hint: "Marks your goals on your savings" },
  thenAndNow: { name: "Then and now", hint: "Compares each account on two dates" },
  inAndOut: { name: "In and out", hint: "Shows the year ahead in your budget" },
  datesAhead: { name: "Dates ahead", hint: "Shows when rates and costs end" },
  daysWorked: { name: "Days worked", hint: "Shows your work log by day" },
  taxSteps: { name: "Tax steps", hint: "Shows the tax bands your pay reaches" },
};

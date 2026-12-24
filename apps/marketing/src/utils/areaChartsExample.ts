import type { AmountBar } from "../components/AmountBars/AmountBars";
import type { ChartBar } from "../components/BarChart/BarChart";
import type { CountChoice } from "../components/CountChoices/CountChoices";
import type { LinePoint } from "../components/LineChart/LineChart";
import type { RingChartPart } from "../components/RingChart/RingChart";
import type { SplitPart } from "../components/SplitBar/SplitBar";

/**
 * The example figures of the area pages' charts, from the household the site uses throughout. They
 * are written out so the charts do not carry the finance engine for fixed figures;
 * `areaChartsExample.test.ts` holds each to what the app itself works out.
 */

const NET_WORTH_BY_MONTH = [
  37_000, 37_260, 37_490, 37_800, 38_080, 38_330, 38_620, 37_720, 38_020, 38_900, 39_500, 40_000,
];

/** One year of recorded balances, January to December. */
export const EXAMPLE_YEAR = {
  year: 2026,
  change: 3000,
  points: NET_WORTH_BY_MONTH.map((y, x): LinePoint => ({
    x,
    y,
    ...(x === 0 && { mark: "£37,000", under: true }),
    ...(x === 11 && { mark: "£40,000" }),
  })),
};

export const EXAMPLE_COUNTED: ReadonlyArray<CountChoice> = [
  { name: "Home minus its mortgage", amount: 20_000, tone: "teal", counts: true },
  { name: "Pension", amount: 21_000, tone: "sky", counts: true },
  { name: "Cash and savings", amount: 5000, tone: "sage", counts: "always" },
  { name: "Student loan", amount: 0, tone: "slate", counts: false },
];

/** Going out in a month, in the app's own groups and order. Savings are not part of it. */
export const EXAMPLE_GOING_OUT: ReadonlyArray<RingChartPart> = [
  { id: "housing", name: "Housing", amount: 800, tone: "teal" },
  { id: "debt", name: "Debt payments", amount: 190, tone: "apricot" },
  { id: "bills", name: "Bills", amount: 280, tone: "sky" },
  { id: "expenses", name: "Expenses", amount: 300, tone: "sage" },
  { id: "other", name: "Other", amount: 250, tone: "slate" },
];

/** What is left over from December 2026, as one cost starts and another ends. */
export const EXAMPLE_MONTHS_AHEAD = {
  from: "2026-12",
  months: 12,
  now: 307,
  starts: { name: "Gym", amount: 35, month: "2027-02" },
  ends: { name: "Phone contract", amount: 28, month: "2027-04" },
  points: [
    { x: 0, y: 307, mark: "£307" },
    { x: 2, y: 272, mark: "£272", under: true },
    { x: 5, y: 300 },
    { x: 11, y: 300, mark: "£300" },
  ] satisfies ReadonlyArray<LinePoint>,
};

/** A month's pay on £35,000 a year, in whole pounds that add up to it. */
export const EXAMPLE_PAY: ReadonlyArray<SplitPart> = [
  { id: "take-home", name: "Take-home pay", amount: 2277, tone: "teal", mark: "£2,277" },
  { id: "tax", name: "Income Tax", amount: 345, tone: "sage" },
  { id: "ni", name: "National Insurance", amount: 149, tone: "apricot" },
  { id: "pension", name: "Pension", amount: 146, tone: "slate" },
];

/** Child Benefit for two children in 2026/27 less the charge, by the higher earner's income. */
export const EXAMPLE_CHILD_BENEFIT = {
  children: 2,
  taxYear: "2026/27" as const,
  points: [
    { x: 55_000, y: 2382, mark: "£2,382 kept up to £60,000" },
    { x: 60_000, y: 2382 },
    { x: 65_000, y: 1787 },
    { x: 70_000, y: 1191 },
    { x: 75_000, y: 596 },
    { x: 80_000, y: 0, mark: "£0" },
  ] satisfies ReadonlyArray<LinePoint>,
};

export const EXAMPLE_ALLOWANCES: ReadonlyArray<AmountBar & { of: number }> = [
  { name: "ISA allowance", amount: 4200, of: 20_000, tone: "sage" },
  { name: "Personal Savings Allowance", amount: 175, of: 1000, tone: "sky" },
  { name: "Dividend allowance", amount: 60, of: 500, tone: "teal" },
];

/** A plan someone typed: yearly spending in today's prices, from each age. */
export const EXAMPLE_SPENDING_BY_AGE: ReadonlyArray<ChartBar> = [
  { name: "67 to 74", value: 26_000, mark: "£26,000 a year" },
  { name: "75 to 84", value: 22_000, mark: "£22,000" },
  { name: "85 and over", value: 19_000, mark: "£19,000" },
];

/** A card and a loan paid off from November 2026: every fourth month, then the month each ends. */
export const EXAMPLE_PAYOFF = {
  owed: 6000,
  extra: 50,
  now: {
    monthly: 190,
    ends: "January 2030",
    points: [
      { x: 0, y: 6000, mark: "£6,000" },
      { x: 4, y: 5436 },
      { x: 8, y: 4855 },
      { x: 12, y: 4256 },
      { x: 16, y: 3638 },
      { x: 20, y: 3002 },
      { x: 24, y: 2345 },
      { x: 28, y: 1668 },
      { x: 32, y: 968 },
      { x: 36, y: 246 },
      { x: 38, y: 0 },
    ] satisfies ReadonlyArray<LinePoint>,
  },
  more: {
    monthly: 240,
    ends: "March 2029",
    points: [
      { x: 0, y: 6000 },
      { x: 4, y: 5230 },
      { x: 8, y: 4427 },
      { x: 12, y: 3589 },
      { x: 16, y: 2713 },
      { x: 20, y: 1808 },
      { x: 24, y: 881 },
      { x: 28, y: 0 },
    ] satisfies ReadonlyArray<LinePoint>,
  },
};

/** What paying off the card by each month would take. */
export const EXAMPLE_FINISH_BY = {
  balance: 1200,
  rate: 22.9,
  bars: [
    { name: "Dec 2027", value: 113, mark: "£113 a month", faint: true },
    { name: "Dec 2028", value: 63, mark: "£63" },
    { name: "Dec 2029", value: 47, mark: "£47", faint: true },
  ] satisfies ReadonlyArray<ChartBar>,
};

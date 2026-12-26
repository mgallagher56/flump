import type { ChartBar } from "../components/BarChart/BarChart";
import type { LinePoint } from "../components/LineChart/LineChart";
import type { SplitPart } from "../components/SplitBar/SplitBar";

const TAX_YEARS = [
  { name: "2024/25", income: 22_000, costs: 2400, bill: 1828, remaining: 17_772 },
  { name: "2025/26", income: 26_000, costs: 3100, bill: 2686, remaining: 20_214 },
  { name: "2026/27", income: 30_000, costs: 4000, bill: 3492, remaining: 22_508 },
] as const;

export const EXAMPLE_TAX_BARS: ReadonlyArray<ChartBar> = TAX_YEARS.map(
  ({ name, income, costs, bill, remaining }) => ({
    name,
    value: income,
    mark: `£${income.toLocaleString("en-GB")}`,
    parts: [
      { name: "costs", value: costs, tone: "slate" },
      { name: "tax bill", value: bill, tone: "apricot" },
      { name: "remaining", value: remaining, tone: "teal" },
    ],
  }),
);

export const EXAMPLE_LATEST_TAX_YEAR = TAX_YEARS[2];

export const EXAMPLE_RETIREMENT = {
  age: 67,
  target: 26_000,
  total: 22_855,
  growthPercent: 5,
  inflationPercent: 2,
  parts: [
    { id: "state-pension", name: "State Pension", amount: 12_548, tone: "sky" },
    { id: "pension", name: "Workplace pension", amount: 10_307, tone: "teal" },
  ] satisfies ReadonlyArray<SplitPart>,
};

export const EXAMPLE_OVERPAYMENT = {
  extra: 100,
  ratePercent: 4.19,
  now: {
    monthly: 800,
    ends: "November 2053",
    points: [
      { x: 0, y: 155_000, mark: "£155,000" },
      { x: 3, y: 145_102 },
      { x: 6, y: 133_880 },
      { x: 9, y: 121_159 },
      { x: 12, y: 106_736 },
      { x: 15, y: 90_386 },
      { x: 18, y: 71_849 },
      { x: 21, y: 50_834 },
      { x: 24, y: 27_010 },
      { x: 27, y: 0 },
    ] satisfies ReadonlyArray<LinePoint>,
  },
  more: {
    monthly: 900,
    ends: "November 2048",
    points: [
      { x: 0, y: 155_000 },
      { x: 3, y: 141_273 },
      { x: 6, y: 125_711 },
      { x: 9, y: 108_068 },
      { x: 12, y: 88_066 },
      { x: 15, y: 65_391 },
      { x: 18, y: 39_683 },
      { x: 21, y: 10_539 },
      { x: 22, y: 0 },
    ] satisfies ReadonlyArray<LinePoint>,
  },
};

export const EXAMPLE_JOINT = {
  balance: 8000,
  counted: 4000,
  parts: [
    { id: "you", name: "Your share", amount: 4000, tone: "teal", mark: "£4,000" },
    { id: "other", name: "Other person", amount: 4000, tone: "slate", mark: "£4,000", faint: true },
  ] satisfies ReadonlyArray<SplitPart>,
};

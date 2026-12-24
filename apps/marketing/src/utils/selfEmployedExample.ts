import type { AmountBar } from "../components/AmountBars/AmountBars";
import type { ChartBar } from "../components/BarChart/BarChart";
import type { TakenOff } from "../components/RunningTotal/RunningTotal";

/**
 * The example figures of the Working for yourself page and its home tile: one invented person who
 * works for themselves in England. Written out here so no page carries the finance engine for a
 * fixed example; `selfEmployedExample.test.ts` holds every one to what the app itself works out.
 */

/** 6h */
export const hoursInWords = (hours: number) => `${hours}h`;

/** One week in the work log: a day with no work has no bar. */
export const EXAMPLE_HOURS: ReadonlyArray<ChartBar> = [
  { name: "Mon", value: 6, mark: "6h" },
  { name: "Tue", value: 4, mark: "4h" },
  { name: "Wed", value: 0 },
  { name: "Thu", value: 7, mark: "7h" },
  { name: "Fri", value: 3, mark: "3h" },
];

/** The week's invoice: its number, the work and the day it was paid. */
export const EXAMPLE_INVOICE = {
  number: "0042",
  hours: 20,
  rate: 40,
  total: 800,
  paidOn: "14 Dec",
} as const;

/** The work timer, 24 minutes and 10 seconds into its second hour. */
export const EXAMPLE_TIMER = { clock: "01:24:10", partOfHour: 1450 / 3600 } as const;

const TAKEN_OFF: ReadonlyArray<TakenOff> = [
  { name: "Costs", amount: 4000, tone: "slate" },
  { name: "Income Tax", amount: 2686, tone: "sage" },
  { name: "National Insurance", amount: 805.8, tone: "apricot" },
];

/** A whole tax year with no other income: what comes in, what is taken off and the bill. */
export const EXAMPLE_TAX_YEAR = {
  taxYear: "2026/27",
  income: 30_000,
  takenOff: TAKEN_OFF,
  left: 22_508.2,
  bill: 3491.8,
} as const;

/** That bill in the tax pot, which counts in whole pounds: one account, month by month. */
export const EXAMPLE_TAX_POT = {
  /** The first month shown, and the months from it to the month the bill is due. */
  from: "2026-12",
  months: 13,
  start: 892,
  monthly: 200,
  bill: 3492,
  due: "31 Jan 2028",
} as const;

const POT_MONTHS = [
  "Dec 2026",
  "Jan 2027",
  "Feb 2027",
  "Mar 2027",
  "Apr 2027",
  "May 2027",
  "Jun 2027",
  "Jul 2027",
  "Aug 2027",
  "Sep 2027",
  "Oct 2027",
  "Nov 2027",
  "Dec 2027",
  EXAMPLE_TAX_POT.due,
];

/** The pot now, then the estimate for each month at the monthly amount, drawn faint. */
export const EXAMPLE_POT_BARS: ReadonlyArray<ChartBar> = POT_MONTHS.map((name, index) => ({
  name,
  value: EXAMPLE_TAX_POT.start + EXAMPLE_TAX_POT.monthly * index,
  ...(index === 0 ? { mark: "£892" } : { faint: true }),
}));

/** A receipt, and the record filled in from it. */
export const EXAMPLE_RECEIPT = {
  paidTo: "Bright Print",
  date: "3 Dec 2026",
  shortDate: "3 Dec",
  items: [
    { name: "Paper", amount: 18 },
    { name: "Ink", amount: 24.5 },
  ],
  total: 42.5,
} as const;

/** Two tax years side by side, on one scale. The later one is the year above. */
export const EXAMPLE_YEARS: ReadonlyArray<{ name: string; bars: ReadonlyArray<ChartBar> }> = [
  {
    name: "Income",
    bars: [
      { name: "2025/26", value: 26_000, mark: "£26,000", faint: true },
      { name: "2026/27", value: 30_000, mark: "£30,000" },
    ],
  },
  {
    name: "Costs",
    bars: [
      { name: "2025/26", value: 3100, mark: "£3,100", faint: true },
      { name: "2026/27", value: 4000, mark: "£4,000" },
    ],
  },
];

const COMPANY_COSTS: ReadonlyArray<AmountBar> = [
  { name: "Accountant", amount: 90, tone: "sky" },
  { name: "Software", amount: 42, tone: "sky" },
  { name: "Insurance", amount: 28, tone: "sky" },
];

/** What a company pays for each month, and what it owes the person who runs it. */
export const EXAMPLE_COMPANY = {
  costs: COMPANY_COSTS,
  monthly: 160,
  yearly: 1920,
  owed: 64,
} as const;

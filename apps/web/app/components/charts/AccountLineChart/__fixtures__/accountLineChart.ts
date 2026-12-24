import type { AccountLineChartData, AccountLineChartRanges } from "../AccountLineChart";

/** £9,900 to £12,480 over a year, then £16,048 after another. */
export const SAVINGS_YEAR: AccountLineChartData = {
  title: "Up £2,580 over the past year",
  summary:
    "Estimate: £16,048 a year from now, if you keep saving the same each month at the interest rates you saved.",
  notes: ["The scale does not start at zero."],
  recorded: [
    [0, 100],
    [12.5, 92],
    [25, 80],
    [37.5, 80],
    [50, 58],
  ],
  carried: [false, false, false, true, false],
  ahead: [
    [50, 58],
    [75, 30],
    [100, 0],
  ],
  amounts: [
    {
      text: "£9,900",
      x: 0,
      y: 100,
      wideOnly: false,
      side: "below",
      anchor: "start",
      now: false,
    },
    { text: "£12,480", x: 50, y: 58, wideOnly: false, side: "above", anchor: "end", now: true },
    { text: "£16,048", x: 100, y: 0, wideOnly: false, side: "above", anchor: "end", now: false },
  ],
  months: [
    { text: "Dec 2025", x: 0, wideOnly: false },
    { text: "Jun 2026", x: 25, wideOnly: true },
    { text: "Now", x: 50, wideOnly: false },
    { text: "Jun 2027", x: 75, wideOnly: true },
    { text: "Dec 2027", x: 100, wideOnly: false },
  ],
  rows: [
    { key: "2025-12", month: "Dec 2025", amount: "£9,900", value: 9900, kind: "Recorded" },
    { key: "2026-12", month: "Dec 2026", amount: "£12,480", value: 12_480, kind: "Recorded" },
    { key: "2027-12", month: "Dec 2027", amount: "£16,048", value: 16_048, kind: "Estimate" },
  ],
};

export const SAVINGS_RANGES: AccountLineChartRanges = {
  year: SAVINGS_YEAR,
  all: { ...SAVINGS_YEAR, title: "Up £8,480 since March 2024" },
};

export const ESTIMATE_ONLY: AccountLineChartRanges = {
  year: {
    ...SAVINGS_YEAR,
    title: "The next 12 months",
    recorded: [[0, 100]],
    carried: [true],
    ahead: [
      [0, 100],
      [100, 0],
    ],
    amounts: [
      { text: "£12,480", x: 0, y: 100, wideOnly: false, side: "below", anchor: "start", now: true },
      { text: "£16,048", x: 100, y: 0, wideOnly: false, side: "above", anchor: "end", now: false },
    ],
    months: [
      { text: "Now", x: 0, wideOnly: false },
      { text: "Jun 2027", x: 50, wideOnly: true },
      { text: "Dec 2027", x: 100, wideOnly: false },
    ],
  },
  all: null,
};

import type { ChartFigureProps } from "./ChartFigure";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const chartFigureStates = {
  falling: {
    title: "Residential mortgage balance history",
    summary:
      "Down £3,300 since May 2026. The open dot is this month's saved balance, not yet recorded.",
    endLabel: "£186,000",
    ends: ["May", "Nov"],
    ticks: [
      { fraction: 0, label: "£186k" },
      { fraction: 0.2857, label: "£187k" },
      { fraction: 0.5714, label: "£188k" },
      { fraction: 0.8571, label: "£189k" },
    ],
    points: [
      { fraction: 0.9429, carried: false },
      { fraction: 0.7857, carried: false },
      { fraction: 0.6286, carried: false },
      { fraction: 0.4714, carried: false },
      { fraction: 0.3143, carried: false },
      { fraction: 0.1571, carried: false },
      { fraction: 0, carried: true },
    ],
  },
  withGap: {
    title: "Net worth over time",
    summary: "Up £500 since August 2026. Filled dots mark months with a check-in.",
    endLabel: "£1,500",
    ends: ["Aug", "Nov"],
    points: [
      { fraction: 0, carried: false },
      { fraction: 0.4, carried: false },
      { fraction: 0.4, carried: true },
      { fraction: 1, carried: false },
    ],
  },
  /** Closed after nearly three years: the last month falls from the top to £0, so the figure goes under it. */
  closed: {
    title: "Cash ISA balance history",
    summary: "Down £5,545 since March 2024.",
    endLabel: "£0",
    ends: ["Mar 24", "Dec 26"],
    points: [
      ...Array.from({ length: 33 }, (_, i) => ({
        fraction: 0.56 + (i * 0.44) / 32,
        carried: false,
      })),
      { fraction: 0, carried: false },
    ],
  },
  flat: {
    title: "Cash ISA balance history",
    summary: "No change since October 2026.",
    endLabel: "£10,000",
    points: [
      { fraction: 0.5, carried: false },
      { fraction: 0.5, carried: false },
    ],
  },
  growing: {
    title: "Pot each year",
    summary: "From £40,000 at 45 to an estimated £310,000 at 67.",
    endLabel: "£310,000",
    forecast: true,
    points: [
      { fraction: 0, carried: false },
      { fraction: 0.3, carried: false },
      { fraction: 0.65, carried: false },
      { fraction: 1, carried: false },
    ],
  },
} satisfies Record<string, ChartFigureProps>;

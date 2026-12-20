import type { ForecastChartProps } from "./ForecastChart";

const KEY = { label: "Lines on the chart", recorded: "Recorded", estimate: "Estimate" };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const forecastChartStates = {
  aboveEstimate: {
    title: "Recorded net worth against the estimate",
    summary: "In November 2026 your recorded net worth was £1,400 and the estimate was £1,300.",
    keyLabels: KEY,
    months: [
      { projected: 1000, recorded: 1000 },
      { projected: 1100, recorded: null },
      { projected: 1200, recorded: 1250 },
      { projected: 1300, recorded: 1400 },
    ],
  },
  flat: {
    title: "Recorded net worth against the estimate",
    summary: "In November 2026 your recorded net worth was £1,000 and the estimate was £1,000.",
    keyLabels: KEY,
    months: [
      { projected: 1000, recorded: 1000 },
      { projected: 1000, recorded: 1000 },
    ],
  },
} satisfies Record<string, ForecastChartProps>;

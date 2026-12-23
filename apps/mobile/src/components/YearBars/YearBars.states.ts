import type { YearBarsProps } from "./YearBars";

const words = {
  title: "Net worth by year",
  summary: "Your net worth in the last month recorded each year.",
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const yearBarsStates = {
  eitherSideOfZero: {
    ...words,
    years: [
      { year: 2024, month: "2024-12", netWorth: -1000, isCurrent: false },
      { year: 2025, month: "2025-12", netWorth: 1000, isCurrent: false },
      { year: 2026, month: "2026-02", netWorth: 3000, isCurrent: true },
    ],
  },
  manyYears: {
    ...words,
    years: Array.from({ length: 9 }, (_, i) => ({
      year: 2018 + i,
      month: `${2018 + i}-12`,
      netWorth: 1250 * (i + 1),
      isCurrent: false,
    })),
  },
} satisfies Record<string, YearBarsProps>;

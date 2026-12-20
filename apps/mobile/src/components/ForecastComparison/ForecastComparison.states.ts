import type { ForecastComparisonProps } from "./ForecastComparison";

const SAV = "a0000000-0000-4000-8000-0000000000aa";
const CUR = "a0000000-0000-4000-8000-0000000000bb";

const row = (accountId: string, ym: string, value: number) => ({
  accountId,
  year: Number(ym.slice(0, 4)),
  month: Number(ym.slice(5, 7)),
  value,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const forecastComparisonStates = {
  /** Web's test household: savings with £100 a month, a flat current account; February skipped. */
  savings: {
    input: {
      accounts: [
        { id: SAV, name: "Savings", type: "Saving", monthlyContribution: 100 },
        { id: CUR, name: "Current account", type: "Current" },
      ],
      details: [
        row(SAV, "2026-01", 1000),
        row(CUR, "2026-01", 500),
        row(SAV, "2026-03", 1300),
        row(CUR, "2026-03", 500),
        row(SAV, "2026-04", 1350),
        row(CUR, "2026-04", 500),
      ],
      currentMonth: "2026-05",
      basis: { countProperty: true, countStudentLoan: false, countPension: false },
      leftOut: [],
    },
  },
} satisfies Record<string, ForecastComparisonProps>;

import type { HistoryBarsProps } from "./HistoryBars";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const historyBarsStates = {
  threeMonths: {
    of: "invoices",
    testID: "paid",
    bars: [
      { id: "2026-10", value: 1200.5, isCurrent: false },
      { id: "2026-11", value: 0, isCurrent: false },
      { id: "2026-12", value: 800, isCurrent: true },
    ],
  },
  aYearOfMonths: {
    of: "invoices",
    testID: "paid",
    bars: Array.from({ length: 12 }, (_, i) => ({
      id: `2026-${String(i + 1).padStart(2, "0")}`,
      value: 400 + i * 50,
      isCurrent: i === 11,
    })),
  },
  taxYears: {
    of: "taxYears",
    testID: "income",
    bars: [
      { id: "2023/24", value: 9000, isCurrent: false },
      { id: "2024/25", value: null, isCurrent: false },
      { id: "2025/26", value: 14_000, isCurrent: false },
      { id: "2026/27", value: 12_500, isCurrent: true },
    ],
  },
} satisfies Record<string, HistoryBarsProps>;

import { barAmounts } from "@flump/copy/barHistory";
import type { ValueBarsProps } from "./ValueBars";

const words = {
  title: "Net worth by year",
  summary: "Your net worth in the last month recorded each year.",
  amounts: barAmounts(),
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const valueBarsStates = {
  eitherSideOfZero: {
    ...words,
    bars: [
      { id: "2024", label: "2024", value: -1000 },
      { id: "2025", label: "2025", value: 1000 },
      { id: "2026", label: "2026", note: "to Feb", value: 3000 },
    ],
  },
  noFigure: {
    ...words,
    bars: [
      { id: "2024", label: "2024", value: 1000 },
      { id: "2025", label: "2025", note: "no figure", value: null },
      { id: "2026", label: "2026", value: 0 },
    ],
  },
  manyYears: {
    ...words,
    bars: Array.from({ length: 9 }, (_, i) => ({
      id: String(2018 + i),
      label: String(2018 + i),
      value: 1250 * (i + 1),
    })),
  },
} satisfies Record<string, ValueBarsProps>;

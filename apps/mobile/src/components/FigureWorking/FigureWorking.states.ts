import type { FigureWorkingProps } from "./FigureWorking";

/*
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The figures
 * are made up for the gallery: £3,200 money in − £2,750 going out = £450 left over each month.
 */
export const figureWorkingStates = {
  sum: {
    working: {
      kind: "sum",
      figureLabel: "left over each month",
      parts: [
        { labelKey: "moneyIn", label: "money in", sign: "+", amount: 3200 },
        { labelKey: "goingOut", label: "going out", sign: "-", amount: 2750 },
      ],
      total: 450,
      resultLabel: "left over each month",
    },
  },
  formula: {
    working: {
      kind: "formula",
      figureLabel: "how many months your savings cover",
      sentence: "£9,000 you could draw on, divided by £1,500 essential spending a month.",
    },
  },
} satisfies Record<string, FigureWorkingProps>;

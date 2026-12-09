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
  /** A sum with a note under it: the note shows as its own short line. */
  sumWithNote: {
    working: {
      kind: "sum",
      figureLabel: "left over each month",
      parts: [
        { labelKey: "moneyIn", label: "money in", sign: "+", amount: 3200 },
        { labelKey: "goingOut", label: "going out", sign: "-", amount: 2750 },
      ],
      total: 450,
      notes: ["Money in is your income after tax."],
    },
  },
  /** A sentence working laid out: £500 a month × 8 months = £4,000, with its layout note. */
  formulaLines: {
    working: {
      kind: "formula",
      figureLabel: "paid into ISAs this tax year",
      sentence: "£500 a month × 8 months since 6 April = £4,000 paid into adult ISAs.",
      lines: [
        { label: "Saved into adult ISAs each month", amount: "£500" },
        { op: "×", label: "Months since 6 April", amount: "8" },
      ],
      result: { label: "Paid into ISAs this tax year", amount: "£4,000" },
      layoutNotes: ["Lump sums, transfers and Junior ISAs are not counted."],
    },
  },
  /** Withdrawn (Hide amounts, E12 S18): no button, so the working cannot be opened. */
  withdrawn: {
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
    offered: false,
  },
} satisfies Record<string, FigureWorkingProps>;

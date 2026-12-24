import type { ToolOutcomeProps } from "./ToolOutcome";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const toolOutcomeStates = {
  /** One money headline with its caption: the overdraft tool at web's example (£1,200 at 39.9%). */
  headlineOnly: {
    headline: {
      label: "Estimated interest a year",
      value: { kind: "money", amount: 479 },
      caption: "£40 a month, charged to your current account.",
    },
    announcement: "Illustration: estimated overdraft interest £479 a year",
  },
  /** A headline and two supporting figures, the most a first view shows. */
  withSupporting: {
    headline: {
      label: "Estimated monthly payment",
      value: { kind: "money", amount: 200 },
      caption:
        "Pays off the balance before the deal ends and interest starts, as long as no fees are added.",
    },
    supporting: [
      {
        label: "Left after minimum payments",
        value: { kind: "money", amount: 1440 },
        caption: "At today's minimum payment.",
      },
      {
        label: "Estimated first-year interest",
        value: { kind: "money", amount: 359 },
        caption: "If nothing more were paid.",
      },
    ],
    announcement: "Illustration: £200 a month pays off the balance before the 0% deal ends",
  },
  /** Words in place of a figure, never £0. */
  words: {
    headline: {
      label: "Estimated debt-free date",
      value: { kind: "text", text: "No balance to repay" },
      caption: "There is no debt balance to pay off.",
    },
    supporting: [
      {
        label: "Total interest, highest rate first (avalanche)",
        value: { kind: "text", text: "Not paid off at these payments" },
      },
    ],
    announcement: "Illustration: there is no debt balance to pay off",
  },
  /**
   * A cash loss with its minus sign in the default ink, and a whole percentage: the Section 24 tool
   * with £12,000 rent, £15,000 interest, £1,000 costs and £60,000 other income.
   */
  lossAndPercent: {
    headline: {
      label: "Estimated tax on rental income",
      value: { kind: "money", amount: 2200 },
      caption: "After the tax credit for mortgage interest.",
    },
    supporting: [
      {
        label: "Estimated cash left a year",
        value: { kind: "money", amount: -6200 },
        caption: "After costs, interest and tax.",
      },
      {
        label: "Tax share of taxable profit",
        value: { kind: "percent", percent: 20 },
        caption: "Rent minus costs. Interest is not taken off.",
      },
    ],
  },
  /**
   * Pence where the engine says to show them: the pay rise tool for £52,000 with a 5% salary
   * sacrifice and Plan 2.
   */
  pence: {
    headline: {
      label: "Estimated take-home from the next £1,000",
      value: { kind: "money", amount: 611.8, fractionDigits: 2 },
      caption: "The rest goes to tax and other deductions.",
    },
  },
} satisfies Record<string, ToolOutcomeProps>;

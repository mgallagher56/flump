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
} satisfies Record<string, ToolOutcomeProps>;

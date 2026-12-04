import type { RecordedReturnsProps } from "./RecordedReturns";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const recordedReturnsStates = {
  /** Fourteen months recorded: two years and a yearly rate overall, with the person's own rate. */
  recorded: {
    rows: [
      {
        id: "sas",
        name: "Stocks and shares ISA",
        assumed: 5,
        monthly: 200,
        balances: [],
        result: {
          status: "ok",
          years: [
            { year: 2025, months: 2, return: 0.0123 },
            { year: 2026, months: 11, return: 0.0612 },
          ],
          overall: { months: 13, annualised: true, return: 0.0581 },
          monthlyContribution: 200,
        },
      },
    ],
  },
  /** A fall: a minus sign in the ordinary colour, nothing paid in. */
  fall: {
    rows: [
      {
        id: "gia",
        name: "General investment account",
        assumed: null,
        monthly: null,
        balances: [],
        result: {
          status: "ok",
          years: [{ year: 2026, months: 4, return: -0.05 }],
          overall: { months: 4, annualised: false, return: -0.05 },
          monthlyContribution: 0,
        },
      },
    ],
  },
  /** Two months recorded: not enough history yet. */
  notEnough: {
    rows: [
      {
        id: "sas",
        name: "Stocks and shares ISA",
        assumed: null,
        monthly: null,
        balances: [],
        result: { status: "not-enough-history", minimumMonths: 3 },
      },
    ],
  },
  /** The balances do not show the monthly contribution. */
  unreliable: {
    rows: [
      {
        id: "sas",
        name: "Stocks and shares ISA",
        assumed: null,
        monthly: 500,
        balances: [],
        result: {
          status: "unreliable",
          reason: "contribution-not-reflected",
          monthlyContribution: 500,
        },
      },
    ],
  },
} satisfies Record<string, RecordedReturnsProps>;

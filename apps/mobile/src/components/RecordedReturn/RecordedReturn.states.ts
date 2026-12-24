import type { RecordedReturnProps } from "./RecordedReturn";

const row: RecordedReturnProps["row"] = {
  id: "gia",
  name: "General investment account",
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
};

const heading = "Estimated return from your recorded balances";

export const recordedReturnStates = {
  recorded: { heading, row, testID: "recorded-return" },
  notEnough: {
    heading,
    row: { ...row, assumed: null, result: { status: "not-enough-history", minimumMonths: 3 } },
    testID: "recorded-return",
  },
} satisfies Record<string, RecordedReturnProps>;

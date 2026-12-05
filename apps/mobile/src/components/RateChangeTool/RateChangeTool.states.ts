import type { RateChangeToolProps } from "./RateChangeTool";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const rateChangeToolStates = {
  /** Mortgage: the home owner's £186,000 at 4.5% with 218 months left, fixed until July 2028. */
  savedMortgage: {
    mode: "saved-mortgage",
    loanGbp: 186_000,
    annualRatePct: 4.5,
    // 218 months in years, as the Mortgage screen passes it.
    termYears: 18.166666666666668,
    deltaPct: 1,
    onDeltaChange: noop,
    fixEnd: { date: "2028-07-20", monthsRemaining: 20, ended: false },
    currentMonthlyPaymentGbp: 1250,
  },
  /** Mortgage estimates: £200,000 at 4.5% over 25 years, 1 point either way. */
  newLoan: {
    mode: "new-loan",
    loanGbp: 200_000,
    annualRatePct: 4.5,
    termYears: 25,
    deltaPct: 1,
    onDeltaChange: noop,
    onLoanChange: noop,
    onRateChange: noop,
  },
  /** Mortgage estimates with no loan or rate yet: the prompt in place of a figure. */
  newLoanEmpty: {
    mode: "new-loan",
    loanGbp: null,
    annualRatePct: null,
    termYears: 25,
    deltaPct: 1,
    onDeltaChange: noop,
    onLoanChange: noop,
    onRateChange: noop,
  },
} satisfies Record<string, RateChangeToolProps>;

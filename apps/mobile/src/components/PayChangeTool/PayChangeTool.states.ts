import type { PayChangeToolProps } from "./PayChangeTool";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payChangeToolStates = {
  /**
   * Web's starting change: a £5,000 rise on £32,000 with a 5% pension (2026/27, England, no
   * student loan) adds £283 a month (worked by hand in the engine's `pay-page.test.ts`).
   */
  starting: {
    change: 5000,
    min: -31_500,
    payChange: {
      held: 5000,
      monthly: 283,
      payBeforeTax: 416,
      parts: { incomeTax: 79, nationalInsurance: 33, pension: 21, studentLoan: 0, takeHome: 283 },
    },
    onChangeChange: noop,
  },
  /** A £5,000 fall on the same pay takes £284 a month off. */
  fall: {
    change: -5000,
    min: -31_500,
    payChange: {
      held: -5000,
      monthly: -284,
      payBeforeTax: -417,
      parts: {
        incomeTax: -79,
        nationalInsurance: -34,
        pension: -20,
        studentLoan: 0,
        takeHome: -284,
      },
    },
    onChangeChange: noop,
  },
  /** Blank: no change. */
  blank: { change: null, min: -31_500, payChange: null, onChangeChange: noop },
} satisfies Record<string, PayChangeToolProps>;

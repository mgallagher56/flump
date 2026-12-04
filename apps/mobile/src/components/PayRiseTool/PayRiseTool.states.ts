import type { PayRiseToolProps } from "./PayRiseTool";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payRiseToolStates = {
  /**
   * Web's starting rise: £5,000 a year on £32,000 with a 5% pension (2026/27, England, no student
   * loan) adds £283 a month (worked by hand in `Pay.test.tsx`).
   */
  starting: { salaryIncrease: 5000, monthlyIncrease: 283, onSalaryIncreaseChange: noop },
  /** Blank: no rise, so no change. */
  blank: { salaryIncrease: null, monthlyIncrease: 0, onSalaryIncreaseChange: noop },
} satisfies Record<string, PayRiseToolProps>;

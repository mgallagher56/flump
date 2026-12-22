import type { IncomeComparisonSharingProps } from "./IncomeComparisonSharing";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const incomeComparisonSharingStates = {
  off: { shares: false, onShareChange: noop },
  on: { shares: true, onShareChange: noop },
  noAnswer: { shares: true, noAnswer: true, onShareChange: noop },
  saving: { shares: false, pending: true, onShareChange: noop },
  failed: { shares: false, failed: true, onShareChange: noop },
} satisfies Record<string, IncomeComparisonSharingProps>;

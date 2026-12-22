import type { IncomeComparisonSharingProps } from "./IncomeComparisonSharing";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const incomeComparisonSharingStates = {
  off: { shares: false, onShareChange: noop },
  on: { shares: true, onShareChange: noop },
  saving: { shares: false, pending: true, onShareChange: noop },
  failed: { shares: false, failed: "failed", onShareChange: noop },
  unconfirmed: { shares: false, failed: "unconfirmed", onShareChange: noop },
} satisfies Record<string, IncomeComparisonSharingProps>;

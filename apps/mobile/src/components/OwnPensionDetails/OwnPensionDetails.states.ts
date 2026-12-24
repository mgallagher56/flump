import type { OwnPensionDetailsProps } from "./OwnPensionDetails";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const ownPensionDetailsStates = {
  /** £60,000 of income and no rate in the profile. */
  saved: { income: 60_000, savedPercent: 0, onEditIncome: noop, onOpenSelfAssessment: noop },
  /** A 5% rate saved in the profile: left out here, and the page says so. */
  withPercent: { income: 60_000, savedPercent: 5, onEditIncome: noop, onOpenSelfAssessment: noop },
  /** No income saved. */
  noIncome: { income: null, savedPercent: 0, onEditIncome: noop, onOpenSelfAssessment: noop },
} satisfies Record<string, OwnPensionDetailsProps>;

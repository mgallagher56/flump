import type { ProjectionNoticeProps } from "./ProjectionNotice";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const projectionNoticeStates = {
  default: {},
  /** The Debt screen's caveat first, then the fixed words (S11). */
  withLead: {
    lead: "Some debts have no APR set, so the estimate uses 0% for them and the real dates may be later.",
  },
} satisfies Record<string, ProjectionNoticeProps>;

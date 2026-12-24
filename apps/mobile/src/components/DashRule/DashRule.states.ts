import type { DashRuleProps } from "./DashRule";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const dashRuleStates = {
  row: {},
  tear: { weight: "tear" },
} satisfies Record<string, DashRuleProps>;

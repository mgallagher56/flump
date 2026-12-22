import type { PageTitleProps } from "./PageTitle";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pageTitleStates = {
  plain: { title: "Settings" },
  withOrbs: { title: "Accounts", orbArea: "accounts" },
  longWithOrbs: { title: "Savings and retirement", orbArea: "savings" },
} satisfies Record<string, PageTitleProps>;

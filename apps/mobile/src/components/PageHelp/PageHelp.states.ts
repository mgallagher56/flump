import type { PageHelpProps } from "./PageHelp";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pageHelpStates = {
  /** The header's button, closed. */
  budget: { page: "budget" },
  /** A section page: its stamp and the section's name. */
  tax: { page: "tax" },
  /** Home: the net worth stamp, no chip. */
  home: { page: "home" },
} satisfies Record<string, PageHelpProps>;

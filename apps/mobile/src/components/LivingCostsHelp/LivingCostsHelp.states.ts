import type { LivingCostsHelpProps } from "./LivingCostsHelp";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const livingCostsHelpStates = {
  default: { onOpenGuide: () => {} },
} satisfies Record<string, LivingCostsHelpProps>;

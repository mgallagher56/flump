import type { OnboardingStepperProps } from "./OnboardingStepper";

const labels = ["Income", "Housing", "Savings", "Review"];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const onboardingStepperStates = {
  first: { labels, current: 1 },
  third: { labels, current: 3 },
  review: { labels, current: 4 },
} satisfies Record<string, OnboardingStepperProps>;

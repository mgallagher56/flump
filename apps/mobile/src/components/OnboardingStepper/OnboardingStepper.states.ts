import type { OnboardingStepperProps } from "./OnboardingStepper";

const labels = ["Income", "Housing", "Savings", "Your Flump"];
const onBack = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const onboardingStepperStates = {
  first: { labels, current: 1, onBack },
  third: { labels, current: 3, onBack },
  review: { labels, current: 4, onBack },
} satisfies Record<string, OnboardingStepperProps>;

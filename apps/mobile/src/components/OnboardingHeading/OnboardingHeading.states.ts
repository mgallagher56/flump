import type { OnboardingHeadingProps } from "./OnboardingHeading";

const description = "Your regular costs show what is left over each month.";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const onboardingHeadingStates = {
  income: { step: "income", title: "Income", description },
  housing: { step: "housing", title: "Housing", description },
  savings: { step: "savings", title: "Savings", description },
  review: { step: "review", title: "Your Flump", description },
} satisfies Record<string, OnboardingHeadingProps>;

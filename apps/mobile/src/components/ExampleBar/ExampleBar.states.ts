import type { ExampleBarProps } from "./ExampleBar";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const exampleBarStates = {
  shown: { onCreateAccount: () => undefined },
} satisfies Record<string, ExampleBarProps>;

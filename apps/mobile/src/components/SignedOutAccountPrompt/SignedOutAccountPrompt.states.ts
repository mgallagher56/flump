import type { SignedOutAccountPromptProps } from "./SignedOutAccountPrompt";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const signedOutAccountPromptStates = {
  default: { onGoToSignIn: noop },
} satisfies Record<string, SignedOutAccountPromptProps>;

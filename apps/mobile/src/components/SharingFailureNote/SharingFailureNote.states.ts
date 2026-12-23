import type { SharingFailureNoteProps } from "./SharingFailureNote";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sharingFailureNoteStates = {
  failed: { failure: "failed", testID: "sharing-error" },
  unconfirmed: { failure: "unconfirmed", testID: "sharing-error" },
  signInAgain: { failure: "signInAgain", testID: "sharing-error" },
} satisfies Record<string, SharingFailureNoteProps>;

import type { DocumentPictureProps } from "./DocumentPicture";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const documentPictureStates = {
  emptyAccounts: { scene: "empty-accounts" },
  emptyDebt: { scene: "empty-debt" },
  notFoundApp: { scene: "not-found-app", size: "sm" },
  onboarding: { scene: "onboarding", size: "sm" },
} satisfies Record<string, DocumentPictureProps>;

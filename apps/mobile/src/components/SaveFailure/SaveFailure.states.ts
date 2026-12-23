import { NEWS_EMAILS, SAVE } from "@flump/copy/settings";
import type { SaveFailureProps } from "./SaveFailure";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const saveFailureStates = {
  failed: { message: SAVE.failed },
  unverified: { message: NEWS_EMAILS.unverified },
} satisfies Record<string, SaveFailureProps>;

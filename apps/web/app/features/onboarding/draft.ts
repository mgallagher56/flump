export { draftFromValues, valuesFromProfile } from "@flump/finance-engine/onboarding";

/** Where "Save and exit" goes. The home page sends a person who has not finished back to setup. */
export const SAVE_AND_EXIT_PATH = "/app/accounts";

export const SAVE_AND_EXIT_ERROR =
  "We could not save your details. They are still in this browser tab. Check your connection and try again.";

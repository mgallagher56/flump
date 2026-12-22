import { SAVE_ERRORS } from "@flump/copy/onboarding";
export { draftFromValues, valuesFromProfile } from "@flump/finance-engine/onboarding";

/** Where "Save and exit" goes. The home page sends a person who has not finished back to setup. */
export const SAVE_AND_EXIT_PATH = "/app/accounts";

/** Where "Save and exit" goes while Accounts is not open yet (rollout flags): Settings is always there. */
export const SAVE_AND_EXIT_PATH_ACCOUNTS_CLOSED = "/app/settings";

export const SAVE_AND_EXIT_ERROR = SAVE_ERRORS.webSaveAndExit;

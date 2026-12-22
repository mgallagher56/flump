/**
 * What a save says when the record changed somewhere else (412), read by web's `services/conflict.ts`
 * and the phone's account forms and budget editor, so one edit here changes them. Its own small
 * file, since every web page reads it and should not load a page's words to do so.
 */
export const CONFLICT_MESSAGE =
  "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.";

/**
 * A delete or reset refused because the sign-in is too old. Here, not with the rest of the account
 * data words, since web reads it on every page. Same words as the backend's message.
 */
export const RECENT_LOGIN = "For your security, sign in again, then try again.";

/** A settings change that saved. */
export const SAVED = "Saved";

/** A settings change that did not save. */
export const SAVE_FAILED = "We could not save that change. Nothing has changed. Try again.";

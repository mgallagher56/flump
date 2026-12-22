/**
 * What a save says when the record changed somewhere else (412), read by web's `services/conflict.ts`
 * and the phone's account forms and budget editor, so one edit here changes them. Its own small
 * file, since every web page reads it and should not load a page's words to do so.
 */
export const CONFLICT_MESSAGE =
  "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.";

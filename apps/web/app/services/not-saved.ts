import type { NotSaved } from "~/services/settled-save.server";

/** Whether an action's answer says that the save did not go through. */
export const isNotSaved = (answer: unknown): answer is NotSaved =>
  typeof answer === "object" && answer !== null && "success" in answer && answer.success === false;

export const isSavedEarlier = (answer: unknown): boolean =>
  isNotSaved(answer) && answer.savedEarlier === true;

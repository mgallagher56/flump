import type { ErrorCode } from "@flump/api-contract";
import { BackendError } from "~/services/backend-error";
import { PLUS_PROMPT_KINDS, PLUS_PROMPT_MESSAGE } from "./plusCopy";
import type { PlusPromptKind } from "./plusCopy";

const PLUS_REQUIRED: ErrorCode = "plus_required";
const PLAN_LIMIT_REACHED: ErrorCode = "plan_limit_reached";

/**
 * Whether the backend refused a call because it is part of Flump Plus (403 `plus_required`) or a
 * free-plan limit was reached (403 `plan_limit_reached`). The backend sends these only while the
 * `plus` area is on for the caller; it stays the control, the app only words the answer.
 */
export function isPlusRefusal(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    error.status === 403 &&
    (error.code === PLUS_REQUIRED || error.code === PLAN_LIMIT_REACHED)
  );
}

const isPromptKind = (value: unknown): value is PlusPromptKind =>
  typeof value === "string" && (PLUS_PROMPT_KINDS as ReadonlyArray<string>).includes(value);

/** The Plus prompt an action answered with (`{ plusPrompt }`), or null for any other answer. */
export function plusPromptOf(actionData: unknown): PlusPromptKind | null {
  if (typeof actionData !== "object" || actionData === null || !("plusPrompt" in actionData)) {
    return null;
  }
  return isPromptKind(actionData.plusPrompt) ? actionData.plusPrompt : null;
}

/** A browser call refused for Plus: the caller shows the prompt, not an error. */
export class PlusPromptError extends Error {
  readonly prompt: PlusPromptKind;

  constructor(prompt: PlusPromptKind, options?: ErrorOptions) {
    super(PLUS_PROMPT_MESSAGE[prompt], options);
    this.name = "PlusPromptError";
    this.prompt = prompt;
  }
}

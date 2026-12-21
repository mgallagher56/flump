import { AskResponse, AskStatusResponse } from "@flump/api-contract";
import type { AskQuestionId } from "@flump/api-contract";
import { ASK_QUESTIONS } from "@flump/finance-engine";
import type { AskPage } from "@flump/finance-engine";
import { apiFetch } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import type { RolloutFeatures } from "~/utils/rollout";

/**
 * The three calls behind "Ask about this page" and the Settings switch, through the same-origin
 * `/api` proxy. A prop on the components that use it, so stories and tests can pass their own.
 */
export interface AskClient {
  status: (signal?: AbortSignal) => Promise<AskStatusResponse>;
  ask: (questionId: AskQuestionId) => Promise<AskResponse>;
  setConsent: (enabled: boolean) => Promise<AskStatusResponse>;
}

/**
 * How long the browser waits for an answer: the backend's model budget (30 seconds for the answer
 * and its review) and its wait for a second click, with room to spare.
 */
const ASK_TIMEOUT_MS = 45_000;

export const askClient: AskClient = {
  status: (signal) => apiFetch("/ask/status", { schema: AskStatusResponse, signal }),
  ask: (questionId) =>
    apiFetch("/ask", {
      method: "POST",
      schema: AskResponse,
      body: { questionId },
      timeoutMs: ASK_TIMEOUT_MS,
      // POST /ask answers 200, so the backend's idempotency claim (create POSTs, 201) skips it:
      // a key would do nothing. A second press is guarded in the dialog and, on the backend, by
      // waiting for the first press's answer.
      idempotencyKey: false,
    }),
  setConsent: (enabled) =>
    apiFetch("/me/ask-consent", { method: "PUT", schema: AskStatusResponse, body: { enabled } }),
};

/** The backend refused the question because the person has not turned AI answers on. */
export function isConsentRequired(error: unknown): boolean {
  return (
    error instanceof BackendError && error.status === 403 && error.code === "ask_consent_required"
  );
}

/**
 * The backend refused because a data set the call needs is not shared in Connect AI's "What AI can
 * use" (409 `ai_data_access_required`): turning answers on needs one set, a question its own sets.
 */
export function isAiDataAccessRequired(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    error.status === 409 &&
    error.code === "ai_data_access_required"
  );
}

/**
 * Whether the `ask` flag is known to be on. Unlike other areas, unknown flags (null) count as off:
 * AI questions are off by default and each one costs a call, so they wait for the list.
 */
export function askFlagOn(features: RolloutFeatures): boolean {
  return features?.includes("ask") === true;
}

/** Whether a page help's page has preset questions in finance-engine's catalogue (`AskPage`). */
export function isAskPage(page: string): page is AskPage {
  return Object.values(ASK_QUESTIONS).some((q) => q.page === page);
}

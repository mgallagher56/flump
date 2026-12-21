/**
 * "Ask about this page" and the AI answers switch through the data door (in-app AI questions,
 * design 19 December 2026; web's `features/ask/askClient.ts`): `GET /ask/status`, `POST /ask` and
 * `PUT /me/ask-consent`. Nothing here is cached or kept on the phone: an answer is read online,
 * shown once, and gone when the sheet closes, as on web. The request carries the question id only;
 * the backend reads the figures itself and sends back Flump's own values in slots.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import { AskResponse, AskStatusResponse } from "@flump/api-contract";
import type { AskQuestionId } from "@flump/api-contract";
import { useMemo } from "react";
import type { ApiClient } from "./apiClient";
import { useApi, useImportWriteApi } from "./ApiProvider";
import type { RolloutFeatures } from "./features";

/** The three calls. A prop on the components that use them, so the gallery and tests pass their own. */
export interface AskClient {
  status: (signal?: AbortSignal) => Promise<AskStatusResponse>;
  ask: (questionId: AskQuestionId) => Promise<AskResponse>;
  setConsent: (enabled: boolean) => Promise<AskStatusResponse>;
}

/** The client, or a rejected call (never a throw while the call is made) when there is none. */
function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new BackendError("unavailable", "/ask");
  }
  return api;
}

/**
 * The calls on the app's clients. `slow` waits 60 seconds (the import client): an answer takes the
 * backend up to 30 seconds for the model and its review, past the default 15. POST /ask answers
 * 200, so the backend's idempotency claim skips it and no key is sent; a second press is refused
 * in the section and, on the backend, by waiting for the first press's answer.
 */
export function askClientFor(api: ApiClient | null, slow: ApiClient | null = api): AskClient {
  return {
    status: async (signal) =>
      need(api).request("/ask/status", { schema: AskStatusResponse, signal }),
    ask: async (questionId) =>
      need(slow).request("/ask", {
        method: "POST",
        schema: AskResponse,
        body: { questionId },
        idempotencyKey: false,
      }),
    setConsent: async (enabled) =>
      need(api).request("/me/ask-consent", {
        method: "PUT",
        schema: AskStatusResponse,
        body: { enabled },
      }),
  };
}

/** The calls on this app's clients. */
export function useAskClient(): AskClient {
  const api = useApi();
  const slow = useImportWriteApi();
  return useMemo(() => askClientFor(api, slow ?? api), [api, slow]);
}

/**
 * Whether the `ask` flag is known to be on. Unlike other areas, unknown flags (null) count as off:
 * AI questions are off by default and each one costs a call, so they wait for the list.
 */
export function askFlagOn(features: RolloutFeatures | undefined): boolean {
  return features?.includes("ask") === true;
}

/** The backend refused the question because the person has not turned AI answers on. */
export function isConsentRequired(error: unknown): boolean {
  return (
    error instanceof BackendError && error.status === 403 && error.code === "ask_consent_required"
  );
}

/** The backend says AI questions (or the question's own area) are closed to this person. */
export function isAskClosed(error: unknown): boolean {
  return isAreaClosed(error);
}

/** Why a call failed, in the kinds the section words differently. */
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

export type AskFailure = "sessionEnded" | "rateLimited" | "noReply";

/**
 * A 401 ends the session; a 429 is refused before the question is looked at; anything else (a
 * timeout, a lost connection, a server error) cannot know whether the backend finished.
 */
export function askFailure(error: unknown): AskFailure {
  if (error instanceof BackendError && error.status === 401) {
    return "sessionEnded";
  }
  if (error instanceof BackendError && error.status === 429) {
    return "rateLimited";
  }
  return "noReply";
}

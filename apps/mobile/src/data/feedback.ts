/**
 * "Send feedback" through the data door (spec 11 Dec 2026, Phone): one `POST /feedback` with what
 * the person typed, the screen's source key, this build's version and the platform. Nothing else
 * is read or sent: no figures, no device ids. Never cached and never kept on the phone: a send
 * that cannot reach Flump says so and the words stay on screen (the outbox is for saved figures
 * and their conflicts, not for notes).
 */
import { BackendError } from "@flump/api-client";
import { CreateFeedbackRequest, CreateFeedbackResponse } from "@flump/api-contract";
import type { FeedbackKind, FeedbackPlatform } from "@flump/api-contract";
import type { ApiClient } from "./apiClient";

export interface FeedbackNote {
  kind: FeedbackKind;
  message: string;
  source: string;
  appVersion: string;
  platform: FeedbackPlatform;
}

/**
 * `sent`, or why not: `offline` (no answer from Flump), `invalid` (the contract refuses it),
 * `rateLimited` (too many in a short while), `inProgress` (409: the first request is still running) or `failed` (anything else).
 */
export type FeedbackSendResult =
  | { status: "sent"; id: string }
  | { status: "offline" | "invalid" | "rateLimited" | "inProgress" | "failed" };

/**
 * Sends one note. `idempotencyKey`: one per draft, the same on its retries, so a retry after a lost
 * answer replays the first answer instead of storing the note twice.
 */
export async function sendFeedback(
  api: ApiClient | null,
  note: FeedbackNote,
  idempotencyKey: string,
): Promise<FeedbackSendResult> {
  const body = CreateFeedbackRequest.safeParse(note);
  if (!body.success) {
    return { status: "invalid" };
  }
  if (!api) {
    return { status: "offline" };
  }
  try {
    const created = await api.request("/feedback", {
      method: "POST",
      body: body.data,
      schema: CreateFeedbackResponse,
      idempotencyKey: `feedback:${idempotencyKey}`.slice(0, 255),
    });
    return { status: "sent", id: created.id };
  } catch (error) {
    if (!(error instanceof BackendError)) {
      return { status: "failed" };
    }
    // No status: the request never had an answer (no network, or timed out).
    if (error.kind === "unavailable" && error.status === undefined) {
      return { status: "offline" };
    }
    if (error.kind === "rate-limited") {
      return { status: "rateLimited" };
    }
    if (error.status === 409) {
      return { status: "inProgress" };
    }
    if (error.kind === "client" && error.status === 400) {
      return { status: "invalid" };
    }
    return { status: "failed" };
  }
}

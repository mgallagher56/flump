import { ReadReceiptResponse, ReceiptReadingStatusResponse } from "@flump/api-contract";
import type { ReceiptReadingSource } from "@flump/api-contract";
import { apiFetch } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import type { RolloutFeatures } from "~/utils/rollout";

/**
 * The calls behind "Fill in from receipt" and its Settings switch, through the same-origin
 * `/api` proxy. A prop on the components that use it, so stories and tests can pass their own.
 */
export interface ReceiptReadingClient {
  status: (signal?: AbortSignal) => Promise<ReceiptReadingStatusResponse>;
  setConsent: (enabled: boolean) => Promise<ReceiptReadingStatusResponse>;
  read: (
    file: File,
    source: ReceiptReadingSource,
    signal: AbortSignal,
  ) => Promise<ReadReceiptResponse>;
}

/** A little longer than the proxy waits, so its answer is the one shown. */
const READ_TIMEOUT_MS = 45_000;

export const receiptReadingClient: ReceiptReadingClient = {
  status: (signal) =>
    apiFetch("/receipt-reading/status", { schema: ReceiptReadingStatusResponse, signal }),
  setConsent: (enabled) =>
    apiFetch("/me/receipt-reading-consent", {
      method: "PUT",
      schema: ReceiptReadingStatusResponse,
      body: { enabled },
    }),
  read: (file, source, signal) =>
    apiFetch(`/tax-records/read-receipt?source=${source}`, {
      method: "POST",
      schema: ReadReceiptResponse,
      upload: { bytes: file, contentType: file.type },
      timeoutMs: READ_TIMEOUT_MS,
      signal,
      // Nothing is created, so there is nothing for a key to protect.
      idempotencyKey: false,
    }),
};

/** The backend refused the file because the person has not turned receipt reading on. */
export const isReceiptConsentRequired = (error: unknown): boolean =>
  error instanceof BackendError &&
  error.status === 403 &&
  error.code === "receipt_reading_consent_required";

/**
 * Whether the `receiptReading` flag is known to be on. Unknown flags (null) count as off, as for AI
 * questions: it is off by default and each read costs a call.
 */
export const isReceiptReadingOn = (features: RolloutFeatures): boolean =>
  features?.includes("receiptReading") === true;

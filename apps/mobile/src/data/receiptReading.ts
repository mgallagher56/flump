/**
 * "Fill in from receipt" and its Settings switch through the data door (web's
 * `features/tax/receiptReading.ts`): `GET /receipt-reading/status`, `POST /tax-records/read-receipt`
 * and `PUT /me/receipt-reading-consent`. The file goes as raw bytes, on a press only, and nothing
 * that comes back is cached or kept on the phone beyond the open form.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import { ReadReceiptResponse, ReceiptReadingStatusResponse } from "@flump/api-contract";
import type { ReceiptReadingSource } from "@flump/api-contract";
import { RECEIPT_READING } from "@flump/copy/receiptReading";
import { useMemo } from "react";
import { useApi, useImportWriteApi, useReceiptDevice } from "./ApiProvider";
import type { RolloutFeatures } from "./features";
import type { ReadyReceipt, ReceiptDevice } from "./receiptFiles";

/** The three calls. A prop on the components that use them, so the gallery and tests pass their own. */
export interface ReceiptReadingClient {
  status: (signal?: AbortSignal) => Promise<ReceiptReadingStatusResponse>;
  setConsent: (enabled: boolean) => Promise<ReceiptReadingStatusResponse>;
  read: (
    file: ReadyReceipt,
    source: ReceiptReadingSource,
    signal: AbortSignal,
  ) => Promise<ReadReceiptResponse>;
}

/** The client or device, or a rejected call (never a throw while the call is made). */
function need<T>(value: T | null): T {
  if (!value) {
    throw new BackendError("unavailable", "/receipt-reading");
  }
  return value;
}

/**
 * The calls on the app's clients. `slow` waits 60 seconds (the import client): a receipt of up to
 * 4 MB goes up, then the backend waits for the model. Nothing is created, so no key is sent.
 */
export function receiptReadingClientFor(
  api: ApiClient | null,
  slow: ApiClient | null,
  device: Pick<ReceiptDevice, "bytesOf"> | null,
): ReceiptReadingClient {
  return {
    status: async (signal) =>
      need(api).request("/receipt-reading/status", {
        schema: ReceiptReadingStatusResponse,
        signal,
      }),
    setConsent: async (enabled) =>
      need(api).request("/me/receipt-reading-consent", {
        method: "PUT",
        schema: ReceiptReadingStatusResponse,
        body: { enabled },
      }),
    read: async (file, source, signal) => {
      const bytes = await need(device).bytesOf(file.uri);
      return need(slow).request(`/tax-records/read-receipt?source=${source}`, {
        method: "POST",
        schema: ReadReceiptResponse,
        upload: { bytes, contentType: file.mimeType },
        idempotencyKey: false,
        signal,
      });
    },
  };
}

/** The calls on this app's clients. */
export function useReceiptReadingClient(): ReceiptReadingClient {
  const api = useApi();
  const slow = useImportWriteApi();
  const device = useReceiptDevice();
  return useMemo(() => receiptReadingClientFor(api, slow ?? api, device), [api, slow, device]);
}

/** Whether the `receiptReading` flag is known to be on. Unknown flags (null) count as off. */
export function receiptReadingFlagOn(features: RolloutFeatures | undefined): boolean {
  return features?.includes("receiptReading") === true;
}

/** The backend refused the file because the person has not turned receipt reading on. */
export function isReceiptConsentRequired(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    error.status === 403 &&
    error.code === "receipt_reading_consent_required"
  );
}

/** The backend says receipt reading is closed to this person. */
export function isReceiptReadingClosed(error: unknown): boolean {
  return isAreaClosed(error);
}

/** Web's line for a call that failed. A 429 is refused before the file is looked at. */
export function receiptReadFailure(error: unknown): string {
  const status = error instanceof BackendError ? error.status : undefined;
  if (status === 401) {
    return RECEIPT_READING.failed.sessionEnded;
  }
  return status === 429 ? RECEIPT_READING.failed.rateLimited : RECEIPT_READING.failed.noReply;
}

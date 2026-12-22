import { BackendError } from "@flump/api-client";
import type { ContractSchema } from "@flump/api-client";
import { RECEIPT_ERROR_CODES, RECEIPT_FILENAME_HEADER } from "@flump/api-contract";
import { RECEIPT } from "@flump/copy/selfAssessment";
import { ifMatchFor } from "./profile";
import type { ReadyReceipt, ReceiptDevice } from "./receiptFiles";

/**
 * How a receipt upload ended, for something that saved: a note (Flump Plus: the free plan's
 * receipts are used up) or an error, each in web's words.
 */
export type ReceiptUploadProblem =
  | { kind: "note"; message: string }
  | { kind: "error"; message: string };

const PLUS_REQUIRED = "plus_required";
const PLAN_LIMIT_REACHED = "plan_limit_reached";

/** Web's `isPlusRefusal`: a 403 for a Flump Plus feature or a free-plan limit. */
const isPlusRefusal = (error: unknown) =>
  error instanceof BackendError &&
  error.status === 403 &&
  (error.code === PLUS_REQUIRED || error.code === PLAN_LIMIT_REACHED);

/** Web's `receiptUploadError`: why the receipt alone did not save, never a code or server words. */
function receiptUploadError(error: unknown): string {
  const code = error instanceof BackendError ? error.code : undefined;
  if (code === RECEIPT_ERROR_CODES.tooLarge || code === "payload_too_large") {
    return RECEIPT.uploadTooLarge;
  }
  if (code === RECEIPT_ERROR_CODES.allowanceFull) {
    return RECEIPT.uploadAllowanceFull;
  }
  if (code === "unsupported_media_type") {
    return RECEIPT.uploadUnreadable;
  }
  if (error instanceof BackendError && error.status === 412) {
    return RECEIPT.uploadConflict;
  }
  return RECEIPT.uploadFailed;
}

/**
 * Sends a receipt's bytes to `path` with a `PUT`: its type, its name percent-encoded in
 * `X-Receipt-Filename` and the version of what it belongs to as `If-Match`. The chosen file and the
 * picker's copy are removed however it ends.
 */
export async function uploadReceiptTo<T>(
  receipts: ReceiptDevice | null,
  {
    path,
    file,
    version,
    schema,
  }: {
    path: string;
    file: ReadyReceipt;
    version: string | null | undefined;
    schema: ContractSchema<T>;
  },
): Promise<{ kind: "saved"; answer: T } | ReceiptUploadProblem> {
  try {
    if (!receipts) {
      throw new Error("No receipt device");
    }
    const bytes = await receipts.bytesOf(file.uri);
    const ifMatch = ifMatchFor(version);
    const answer = await receipts.uploadApi.request(path, {
      method: "PUT",
      upload: {
        bytes,
        contentType: file.mimeType,
        headers: { [RECEIPT_FILENAME_HEADER]: encodeURIComponent(file.name) },
      },
      schema,
      ...(ifMatch && { ifMatch }),
    });
    return { kind: "saved", answer };
  } catch (error) {
    return isPlusRefusal(error)
      ? { kind: "note", message: RECEIPT.plusNote }
      : { kind: "error", message: receiptUploadError(error) };
  } finally {
    // Saved, refused or failed, the upload is over: the file and the picker's copy go.
    await receipts?.discardChosen(file).catch(() => undefined);
  }
}

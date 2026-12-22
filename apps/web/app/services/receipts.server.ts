import {
  RECEIPT_DRIVE_FILE_ID_HEADER,
  RECEIPT_ERROR_CODES,
  RECEIPT_FILENAME_HEADER,
} from "@flump/api-contract";
import type { ErrorCode } from "@flump/api-contract";
import { RECEIPT } from "@flump/copy/selfAssessment";
import type { LoaderFunctionArgs } from "react-router";
import { backendFetchBytes } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { isConflict } from "~/services/conflict";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";

/** Receipts, as Self Assessment records and business payments keep them. */

/** The receipt file a form sent (a multipart file part), or null when it sent none. */
export const receiptFileFrom = (formData: FormData): File | null => {
  const file = formData.get("receiptFile");
  return file instanceof File && file.size > 0 ? file : null;
};

/** Why a receipt upload failed, for a record that did save. Never a code or a server message. */
export const receiptUploadError = (error: unknown): string => {
  const code = error instanceof BackendError ? error.code : undefined;
  const tooLarge: ErrorCode = "payload_too_large";
  const unreadable: ErrorCode = "unsupported_media_type";
  if (code === RECEIPT_ERROR_CODES.tooLarge || code === tooLarge) {
    return RECEIPT.uploadTooLarge;
  }
  if (code === RECEIPT_ERROR_CODES.allowanceFull) {
    return RECEIPT.uploadAllowanceFull;
  }
  if (code === unreadable) {
    return RECEIPT.uploadUnreadable;
  }
  // The version sent was the one just saved: something else has changed the record since.
  return isConflict(error) ? RECEIPT.uploadConflict : RECEIPT.uploadFailed;
};

/**
 * The receipt upload's own headers: the file name, percent-encoded so any name fits in a header,
 * and the Drive file id for a file copied from Google Drive. A plain upload sends no id, which
 * clears any the record had.
 */
const receiptHeaders = (file: File, driveFileId: string | null) => {
  const named = { [RECEIPT_FILENAME_HEADER]: encodeURIComponent(file.name) };
  return driveFileId ? { ...named, [RECEIPT_DRIVE_FILE_ID_HEADER]: driveFileId } : named;
};

/** A receipt of up to 4 MB on a slow connection to the bucket takes longer than a JSON write. */
const RECEIPT_UPLOAD_TIMEOUT_MS = 30_000;

/** The options of `backendFetch` that send a receipt's bytes to its own route. */
export const receiptUpload = async (file: File, driveFileId: string | null = null) => ({
  upload: {
    bytes: await file.arrayBuffer(),
    contentType: file.type,
    headers: receiptHeaders(file, driveFileId),
  },
  timeoutMs: RECEIPT_UPLOAD_TIMEOUT_MS,
});

const RASTER_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const SERVED_TYPES = new Set([...RASTER_TYPES, "application/pdf"]);

/**
 * RFC 5987 `filename*` value. encodeURIComponent already escapes separators, quotes and control
 * characters; the extra pass covers the few it leaves alone.
 */
const encodeFilename = (name: string): string =>
  encodeURIComponent(name).replaceAll(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

const hardeningHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "sandbox; default-src 'none'",
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
} as const;

/**
 * Streams one receipt from `path` through the signed-in session, so the browser never holds the
 * bytes in loader data or the token. The backend scopes by owner.
 */
export const serveReceipt = async (args: LoaderFunctionArgs, path: string) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });

  try {
    const receipt = await backendFetchBytes(path, {
      accessToken: token,
      signal: args.request.signal,
    });
    const mime = receipt.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    const known = SERVED_TYPES.has(mime);
    const disposition = RASTER_TYPES.has(mime) ? "inline" : "attachment";
    const name = encodeFilename(receipt.filename || "receipt");
    return new Response(receipt.body, {
      status: 200,
      headers: {
        ...hardeningHeaders,
        "Content-Type": known ? mime : "application/octet-stream",
        "Content-Disposition": `${known ? disposition : "attachment"}; filename*=UTF-8''${name}`,
        "Content-Length": String(receipt.body.byteLength),
      },
    });
  } catch (error) {
    if (error instanceof BackendError && error.kind === "not-found") {
      return new Response("We cannot find that receipt.", {
        status: 404,
        headers: hardeningHeaders,
      });
    }
    throw error;
  }
};

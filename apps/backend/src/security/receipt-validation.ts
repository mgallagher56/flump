import {
  RECEIPT_ERROR_CODES,
  RECEIPT_IMAGE_MIME_TYPES,
  RECEIPT_MIME_TYPES,
  receiptMaxBytes,
} from "@flump/api-contract";
import type { ReceiptImageMimeType, ReceiptMimeType } from "@flump/api-contract";
import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";

export type { ReceiptMimeType } from "@flump/api-contract";

/**
 * Decoded size cap (5 MB) of a receipt stored the old way, as a data URL in
 * tax_records.receipt_data. Applies to reading and moving those rows only; an upload is held to
 * the per-type caps in the contract (validateReceiptUpload).
 */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
const RECEIPT_FILENAME_MAX = 255;

const DATA_URL = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/;

const hasPrefix = (bytes: Buffer, prefix: Array<number>, offset = 0): boolean =>
  bytes.length >= offset + prefix.length && prefix.every((b, i) => bytes[offset + i] === b);

const SNIFFERS: Record<ReceiptMimeType, (b: Buffer) => boolean> = {
  "image/png": (b) => hasPrefix(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/jpeg": (b) => hasPrefix(b, [0xff, 0xd8, 0xff]),
  "image/webp": (b) =>
    hasPrefix(b, [0x52, 0x49, 0x46, 0x46]) && hasPrefix(b, [0x57, 0x45, 0x42, 0x50], 8),
  "application/pdf": (b) => hasPrefix(b, [0x25, 0x50, 0x44, 0x46, 0x2d]),
};

const isAllowedMime = (mime: string): mime is ReceiptMimeType =>
  (RECEIPT_MIME_TYPES as ReadonlyArray<string>).includes(mime);

/** Identify an allowed receipt type from its leading bytes, or null. */
export const sniffReceiptMime = (bytes: Buffer): ReceiptMimeType | null =>
  RECEIPT_MIME_TYPES.find((mime) => SNIFFERS[mime](bytes)) ?? null;

// C0/C1 controls, zero-width and bidi formatting characters, BOM.
const FORBIDDEN_RANGES: Array<[number, number]> = [
  [0x00_00, 0x00_1f],
  [0x00_7f, 0x00_9f],
  [0x20_0b, 0x20_0f],
  [0x20_2a, 0x20_2e],
  [0x20_66, 0x20_69],
  [0xfe_ff, 0xfe_ff],
];

const hasForbiddenNameChar = (value: string): boolean => {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (FORBIDDEN_RANGES.some(([lo, hi]) => code >= lo && code <= hi)) {
      return true;
    }
  }
  return false;
};

export const validateReceiptFilename = (name: unknown): void => {
  if (typeof name !== "string") {
    throw new BadRequestException("Invalid receipt filename");
  }
  if (name.length === 0 || name.length > RECEIPT_FILENAME_MAX) {
    throw new BadRequestException("Invalid receipt filename length");
  }
  // Separators are rejected, so "Receipt..pdf" is harmless; names made only of
  // dots and spaces ("..", ". .") are not real filenames.
  if (/[/\\]/.test(name) || hasForbiddenNameChar(name) || /^[. ]+$/.test(name)) {
    throw new BadRequestException("Invalid receipt filename");
  }
};

/**
 * Validates the receipt fields of a tax record write. Null or absent data is
 * allowed (clearing a receipt). Throws 400 on any failure. Returns the validated,
 * lowercased MIME type when data is present, otherwise null.
 */
export const validateReceipt = (fields: {
  receiptFilename?: unknown;
  receiptMimeType?: unknown;
  receiptData?: unknown;
}): ReceiptMimeType | null => {
  const { receiptFilename, receiptMimeType, receiptData } = fields;
  if (receiptFilename !== undefined && receiptFilename !== null) {
    validateReceiptFilename(receiptFilename);
  }
  if (receiptData === undefined || receiptData === null) {
    return null;
  }
  if (typeof receiptData !== "string") {
    throw new BadRequestException("Invalid receipt data");
  }

  const match = DATA_URL.exec(receiptData);
  if (!match) {
    throw new BadRequestException("Receipt must be a base64 data URL");
  }
  const declared = (match[1] ?? "").toLowerCase();
  const base64 = match[2] ?? "";
  if (!isAllowedMime(declared)) {
    throw new BadRequestException("Unsupported receipt type");
  }
  if (receiptMimeType !== undefined && receiptMimeType !== null && receiptMimeType !== declared) {
    throw new BadRequestException("Receipt type does not match its data");
  }

  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const decodedSize = Math.floor((base64.length * 3) / 4) - padding;
  if (decodedSize > RECEIPT_MAX_BYTES) {
    throw new BadRequestException("Receipt is larger than 5 MB");
  }

  const bytes = Buffer.from(base64, "base64");
  if (sniffReceiptMime(bytes) !== declared) {
    throw new BadRequestException("Receipt content does not match its declared type");
  }
  return declared;
};

/**
 * The raw request body of a receipt upload as bytes. The raw body parser hands over a Buffer only
 * for a receipt content type; for anything else the body can be a parsed string, array or object,
 * so nothing outside a byte array is read as the file (it becomes empty, which is refused).
 */
export const receiptBytes = (body: unknown): Buffer =>
  body instanceof Uint8Array
    ? Buffer.from(body.buffer, body.byteOffset, body.byteLength)
    : Buffer.alloc(0);

/** Checks a receipt file against the types a route takes; see its two callers below. */
const validateFile = <T extends ReceiptMimeType>(
  bytes: Buffer,
  contentType: unknown,
  types: ReadonlyArray<T>,
  message: string,
): T => {
  const value =
    typeof contentType === "string" ? contentType.split(";")[0]?.trim().toLowerCase() : undefined;
  const declared = types.find((type) => type === value);
  if (declared === undefined) {
    throw new UnsupportedMediaTypeException({ code: "unsupported_media_type", message });
  }
  if (bytes.length === 0) {
    throw new BadRequestException("The receipt file is empty");
  }
  if (bytes.length > receiptMaxBytes(declared)) {
    throw new PayloadTooLargeException({
      code: RECEIPT_ERROR_CODES.tooLarge,
      message: "This file is larger than receipts can be.",
    });
  }
  if (sniffReceiptMime(bytes) !== declared) {
    throw new UnsupportedMediaTypeException({
      code: "unsupported_media_type",
      message: "The file is not the type it says it is.",
    });
  }
  return declared;
};

/**
 * Checks an uploaded receipt (`PUT tax-records/:id/receipt`): the declared Content-Type must be an
 * allowed one, the bytes must start like that type, and the size must be within the type's cap.
 * Returns the checked type.
 */
export const validateReceiptUpload = (bytes: Buffer, contentType: unknown): ReceiptMimeType =>
  validateFile(bytes, contentType, RECEIPT_MIME_TYPES, "Use a PNG, JPEG, WebP or PDF file.");

/** The same checks for a photo AI is to read (`POST tax-records/read-receipt`): no PDF. */
export const validateReceiptPhoto = (bytes: Buffer, contentType: unknown): ReceiptImageMimeType =>
  validateFile(bytes, contentType, RECEIPT_IMAGE_MIME_TYPES, "Use a PNG, JPEG or WebP file.");

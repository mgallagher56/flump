import { DRIVE_FILE_ID_PATTERN } from "@flump/api-contract";
import type { ReceiptMimeType } from "@flump/api-contract";
import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  StreamableFile,
} from "@nestjs/common";
import type { EntityManager } from "typeorm";
import {
  receiptBytes,
  sniffReceiptMime,
  validateReceiptFilename,
  validateReceiptUpload,
} from "../security/receipt-validation";
import type { ReceiptCleanup } from "./receipt-cleanup";
import type { ReceiptObjectStore } from "./receipt-object-store";
import {
  abandonReceiptKey,
  claimReceiptKey,
  getReceiptObject,
  putReceiptObject,
  ReceiptReservationLostError,
  reserveReceiptKey,
} from "./receipt-objects";

/** A stored receipt that passed re-validation, ready to stream. */
export interface ReceiptFile {
  bytes: Buffer;
  type: string;
  filename: string | null;
}

/** One receipt upload, as a receipt route receives it. */
export interface ReceiptUpload {
  body: unknown;
  contentType: unknown;
  filenameHeader: unknown;
  /** `X-Receipt-Drive-File-Id`, when the file was picked from Google Drive. */
  driveFileIdHeader?: unknown;
  expected: Date | undefined;
}

/** A receipt file already written to object storage, to be saved on its row. */
export interface StoredReceipt {
  key: string;
  size: number;
  mimeType: ReceiptMimeType;
  filename: string;
  /** The Google Drive file the person picked it from, else null (it clears any earlier link). */
  driveFileId: string | null;
}

export const RECEIPT_EXTENSION: Record<ReceiptMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * The upload's file name from its percent-encoded header, else `receipt.<ext>` for its type; 400
 * when it does not decode or fails.
 */
const receiptFilenameFrom = (header: unknown, mime: ReceiptMimeType): string => {
  if (header === undefined || header === null || header === "") {
    return `receipt.${RECEIPT_EXTENSION[mime]}`;
  }
  // A repeated header arrives as a list: refused like any other malformed name.
  if (typeof header !== "string") {
    throw new BadRequestException("Invalid receipt filename");
  }
  let name: string;
  try {
    name = decodeURIComponent(header);
  } catch {
    throw new BadRequestException("Invalid receipt filename");
  }
  validateReceiptFilename(name);
  return name;
};

/**
 * The Drive file id from `X-Receipt-Drive-File-Id`, else null (a file from the device); 400 when
 * it is not a Drive id's shape. The id is only a link back: the bytes are checked as any upload.
 */
const receiptDriveFileIdFrom = (header: unknown): string | null => {
  if (header === undefined || header === null || header === "") {
    return null;
  }
  // A repeated header arrives as a list: refused like any other malformed id.
  if (typeof header !== "string" || !DRIVE_FILE_ID_PATTERN.test(header)) {
    throw new BadRequestException("Invalid Google Drive file id");
  }
  return header;
};

/**
 * Stores an uploaded receipt for the row `id`: checks type, size and name, runs `check` (the row and
 * the allowance: a quick refusal before any upload), encrypts the bytes for that row, writes them
 * under a new opaque key, and runs `save` in a transaction to put the key on the row. The key is
 * queued for deletion before the write, and the save's transaction removes that entry, so an object
 * whose save failed (or never ran) is deleted by the clean-up.
 */
export async function storeReceipt<Row>(
  deps: { manager: EntityManager; store: ReceiptObjectStore; cleanup: ReceiptCleanup },
  id: string,
  upload: ReceiptUpload,
  steps: {
    check: (size: number) => Promise<void>;
    save: (em: EntityManager, receipt: StoredReceipt) => Promise<{ row: Row; replaced: boolean }>;
  },
): Promise<Row> {
  const { manager, store, cleanup } = deps;
  const bytes = receiptBytes(upload.body);
  const mimeType = validateReceiptUpload(bytes, upload.contentType);
  const filename = receiptFilenameFrom(upload.filenameHeader, mimeType);
  const driveFileId = receiptDriveFileIdFrom(upload.driveFileIdHeader);
  await steps.check(bytes.length);

  const reservation = await reserveReceiptKey(manager);
  const { key } = reservation;
  try {
    await putReceiptObject(store, key, id, bytes);
    const { row, replaced } = await manager.transaction(async (em) => {
      const saved = await steps.save(em, {
        key,
        size: bytes.length,
        mimeType,
        filename,
        driveFileId,
      });
      await claimReceiptKey(em, reservation);
      return saved;
    });
    if (replaced) {
      cleanup.kick();
    }
    return row;
  } catch (error) {
    await abandonReceiptKey(manager, key);
    cleanup.kick();
    if (error instanceof ReceiptReservationLostError) {
      throw new ServiceUnavailableException("The receipt upload took too long. Try again.");
    }
    throw error;
  }
}

/**
 * The receipt file kept under `key` for `row`, decrypted for that row (another row's object never
 * decrypts) and its type sniffed again. A missing object or one that fails those checks is a 404
 * rather than served content; a bucket that fails or times out is a 503.
 */
export async function readStoredReceipt(
  store: ReceiptObjectStore,
  key: string,
  row: { id: string; receiptFilename: string | null },
): Promise<ReceiptFile> {
  let bytes: Buffer | null;
  try {
    bytes = await getReceiptObject(store, key, row.id);
  } catch {
    // The bucket failed or timed out: the receipt may well be there, so not a 404.
    throw new ServiceUnavailableException("Receipts cannot be read just now. Try again.");
  }
  const type = bytes ? sniffReceiptMime(bytes) : null;
  if (!bytes || !type) {
    throw new NotFoundException("Receipt not found");
  }
  return { bytes, type, filename: row.receiptFilename ?? null };
}

/** The file as a download, with its name percent-encoded so no character of it is a header's. */
export function receiptDownload({ bytes, type, filename }: ReceiptFile): StreamableFile {
  const encodedName = encodeURIComponent(filename ?? "receipt").replaceAll(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return new StreamableFile(bytes, {
    type,
    length: bytes.length,
    disposition: `attachment; filename*=UTF-8''${encodedName}`,
  });
}

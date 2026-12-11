import type { ReceiptMimeType } from "@flump/api-contract";
import { decryptReceiptData, isEncryptedToken } from "@flump/banking/server";
import type { DataSource } from "typeorm";
import { sniffReceiptMime, validateReceipt } from "../security/receipt-validation";
import type { ReceiptObjectStore } from "./receipt-object-store";
import {
  abandonReceiptKey,
  claimReceiptKey,
  putReceiptObject,
  reserveReceiptKey,
} from "./receipt-objects";

/** Rows read per page. A legacy row holds up to about 13.5 MB of text (5 MB, base64, then hex). */
const MOVE_BATCH = 10;

const EXTENSION: Record<ReceiptMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export interface MoveReport {
  /** Receipts now in object storage, their column cleared. */
  moved: number;
  /** Dry run: receipts that would be moved. */
  wouldMove: number;
  /**
   * Rows whose stored data does not decrypt or fails the receipt rules: left as they are (the
   * receipt route already answers 404 for them). Their record ids, for the operator to look at.
   */
  unreadable: Array<string>;
  /** Rows changed by someone else while this one ran (a new upload or a removal): left alone. */
  changedMeanwhile: number;
  /** Bytes of receipt files moved, to compare with the database size afterwards. */
  bytesMoved: number;
}

interface LegacyRow {
  id: string;
  receipt_data: string;
  receipt_filename: string | null;
  receipt_mime_type: string | null;
}

/** The file inside a legacy `receipt_data` value, or null when it does not decrypt or check out. */
export function legacyReceiptBytes(
  row: Pick<LegacyRow, "id" | "receipt_data" | "receipt_filename" | "receipt_mime_type">,
): { bytes: Buffer; type: ReceiptMimeType } | null {
  try {
    const stored = row.receipt_data;
    const plaintext = isEncryptedToken(stored) ? decryptReceiptData(stored, row.id) : stored;
    const mime = validateReceipt({
      receiptFilename: row.receipt_filename,
      receiptMimeType: row.receipt_mime_type,
      receiptData: plaintext,
    });
    const bytes = Buffer.from(plaintext.slice(plaintext.indexOf(",") + 1), "base64");
    const type = mime ?? sniffReceiptMime(bytes);
    return type && bytes.length > 0 ? { bytes, type } : null;
  } catch {
    return null;
  }
}

/**
 * Moves every receipt still in `tax_records.receipt_data` to object storage: decrypts it (or reads
 * the plaintext from before SEC-D), checks it by the rules it was stored under, encrypts the bytes
 * for the record (binary, same keyring and record id AAD), writes them under a new opaque key, then
 * in one statement saves the key, size, type and name and clears the column, only while the row
 * still holds exactly the data that was read. `updated_at` is left alone: the record did not
 * change for its owner. Safe to run again: a moved row no longer matches, and a key whose save did
 * not happen is queued for deletion (reserveReceiptKey). A save whose queue entry the clean-up
 * took meanwhile rolls back and stops the run (claimReceiptKey). No allowance applies: these are receipts
 * people already have.
 */
export async function moveLegacyReceipts(
  db: DataSource,
  store: ReceiptObjectStore,
  options: { dryRun?: boolean; batch?: number } = {},
): Promise<MoveReport> {
  const report: MoveReport = {
    moved: 0,
    wouldMove: 0,
    unreadable: [],
    changedMeanwhile: 0,
    bytesMoved: 0,
  };
  const batch = options.batch ?? MOVE_BATCH;
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const rows: Array<LegacyRow> = await db.query(
      `SELECT "id", "receipt_data", "receipt_filename", "receipt_mime_type" FROM "tax_records"
       WHERE "receipt_data" IS NOT NULL AND "receipt_key" IS NULL AND "id" > $1
       ORDER BY "id" LIMIT $2`,
      [after, batch],
    );
    for (const row of rows) {
      after = row.id;
      const file = legacyReceiptBytes(row);
      if (!file) {
        report.unreadable.push(row.id);
        continue;
      }
      if (options.dryRun) {
        report.wouldMove += 1;
        report.bytesMoved += file.bytes.length;
        continue;
      }
      const reservation = await reserveReceiptKey(db);
      const { key } = reservation;
      try {
        await putReceiptObject(store, key, row.id, file.bytes);
        const saved = await db.transaction(async (em) => {
          const [, affected]: [unknown, number] = await em.query(
            `UPDATE "tax_records" SET "receipt_key" = $1, "receipt_size" = $2,
               "receipt_mime_type" = $3, "receipt_filename" = COALESCE("receipt_filename", $4),
               "receipt_data" = NULL
             WHERE "id" = $5 AND "receipt_key" IS NULL AND "receipt_data" = $6`,
            [
              key,
              file.bytes.length,
              file.type,
              `receipt.${EXTENSION[file.type]}`,
              row.id,
              row.receipt_data,
            ],
          );
          if (affected === 1) {
            // Throws when the clean-up took the entry meanwhile: the save rolls back.
            await claimReceiptKey(em, reservation);
          }
          return affected === 1;
        });
        if (saved) {
          report.moved += 1;
          report.bytesMoved += file.bytes.length;
        } else {
          report.changedMeanwhile += 1;
          await abandonReceiptKey(db, key);
        }
      } catch (error) {
        await abandonReceiptKey(db, key);
        throw error;
      }
    }
    if (rows.length < batch) {
      return report;
    }
  }
}

/** The report as log lines: counts and record ids only, never a file name or any receipt data. */
export function describeMoveReport(report: MoveReport, dryRun: boolean): Array<string> {
  return [
    dryRun
      ? `receipts_to_object_storage dry_run would_move=${report.wouldMove} bytes=${report.bytesMoved}`
      : `receipts_to_object_storage moved=${report.moved} bytes=${report.bytesMoved} changed_meanwhile=${report.changedMeanwhile}`,
    `receipts_to_object_storage unreadable=${report.unreadable.length}${report.unreadable.length > 0 ? ` record_ids=${report.unreadable.join(",")}` : ""}`,
  ];
}

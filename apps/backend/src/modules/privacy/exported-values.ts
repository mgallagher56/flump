import { decryptReceiptData, isEncryptedToken } from "@flump/banking/server";
import { z } from "zod";
import type { ExportRow, StoredValue } from "../../user-data/user-data";
import { revertDataForExport } from "./undo-data-names";

/** A tax record's receipt, decrypted (SEC-D, L4), so no export carries the ciphertext envelope. */
export function readableReceipt(stored: StoredValue, row: ExportRow): StoredValue {
  return typeof stored === "string" && isEncryptedToken(stored) && typeof row.id === "string"
    ? decryptReceiptData(stored, row.id)
    : stored;
}

/** The names a change set's undo data keeps as stored, read as the other sections read them. */
export function readableUndoData(stored: StoredValue): StoredValue {
  const json = z.json().safeParse(stored ?? null);
  return json.success ? revertDataForExport(json.data) : stored;
}

/**
 * A budget line linked to a saved fact stores no amount of its own: its stored 0 is never a
 * figure, so the export says so with null. The fact itself is in the profile section.
 */
export function unlessLinked(stored: StoredValue, row: ExportRow): StoredValue {
  return row.linkKind ? null : stored;
}

/** JSON kept as text, as the value it holds. */
export function jsonOrStoredText(stored: StoredValue): StoredValue {
  if (typeof stored !== "string") {
    return stored;
  }
  try {
    return z.json().parse(JSON.parse(stored));
  } catch {
    return stored;
  }
}

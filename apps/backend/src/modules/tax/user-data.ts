import { decryptReceiptData, isEncryptedToken } from "@flump/banking/server";
import { TaxRecord } from "../../entities/tax-record.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";
import type { ExportRow, StoredValue } from "../../user-data/user-data";

/** A tax record's receipt, decrypted (SEC-D, L4), so no export carries the ciphertext envelope. */
function readableReceipt(stored: StoredValue, row: ExportRow): StoredValue {
  return typeof stored === "string" && isEncryptedToken(stored) && typeof row.id === "string"
    ? decryptReceiptData(stored, row.id)
    : stored;
}

export const TAX_RECORDS = table({
  entity: TaxRecord,
  key: "taxRecords",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "type",
      "source",
      "category",
      "name",
      "amount",
      "frequency",
      "date",
      "endDate",
      "notes",
      "receiptFilename",
      "receiptMimeType",
      "receiptData",
      "receiptDriveFileId",
      "accountId",
      "createdAt",
      "updatedAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      receiptKey:
        "the receipt's opaque key in object storage, meaningless outside the app; the file itself is exported as receiptData",
      receiptSize:
        "the receipt file's size, kept for the receipt allowance; the file itself is exported as receiptData",
      receiptAttachedAt:
        "internal timestamp of when the receipt was attached, for the per-tax-year plan limit",
    },
    orderBy: ["id"],
    // Each row's receipt file (up to 4 MB) is read from object storage into receiptData.
    batchSize: 5,
    holds: "data",
    receiptFiles: true,
    exported: { receiptData: readableReceipt },
  },
  reset: { kind: "financial-clear", reason: "tax records and receipts are financial data" },
  valueMap: {
    facts: {
      type: "tax-records",
      source: "tax-records",
      category: "tax-records",
      name: "tax-records",
      amount: "tax-records",
      frequency: "tax-records",
      date: "tax-records",
      endDate: "tax-records",
      notes: "tax-records",
      receiptFilename: "tax-records",
      receiptMimeType: "tax-records",
      receiptData: "tax-records",
      receiptDriveFileId: "tax-records",
      accountId: "tax-records",
    },
    notFacts: {
      id: ROW_ID,
      userId: OWNER,
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
      receiptKey:
        "where the receipt file is kept in object storage, an opaque key; the file is the tax-records fact",
      receiptSize: "the receipt file's size, for the receipt allowance; not a fact about money",
      receiptAttachedAt: "when the receipt was attached, for the per-tax-year plan limit",
    },
  },
});

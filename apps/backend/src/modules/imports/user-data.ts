import { z } from "zod";
import { ImportBatch } from "../../entities/import-batch.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";
import type { StoredValue } from "../../user-data/user-data";
import { revertDataForExport } from "./undo-data-names";

/** The names a change set's undo data keeps as stored, read as the other sections read them. */
function readableUndoData(stored: StoredValue): StoredValue {
  const json = z.json().safeParse(stored ?? null);
  return json.success ? revertDataForExport(json.data) : stored;
}

export const IMPORT_BATCHES = table({
  entity: ImportBatch,
  key: "importBatches",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "status",
      "payload",
      "counts",
      "validationErrors",
      "revertData",
      "createdAt",
      "updatedAt",
      "committedAt",
      "revertedAt",
      "expiresAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      idempotencyKey: "a random retry key made by the browser, not personal data",
    },
    orderBy: ["id"],
    batchSize: 20,
    holds: "data",
    exported: { revertData: readableUndoData },
  },
  reset: {
    kind: "financial-clear",
    reason:
      "staged imports and change sets hold account names, values and proposed changes, and their undo data",
  },
  valueMap: {
    facts: { payload: "staged-changes", revertData: "staged-changes" },
    notFacts: {
      id: ROW_ID,
      userId: OWNER,
      status: "where the import is in its staged, committed or reverted steps",
      idempotencyKey: "a random retry key made by the browser",
      counts: "how many rows the import holds, for the review screen",
      validationErrors: "problems found in the file or the changes, for the review screen",
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
      committedAt: "when the import was committed",
      revertedAt: "when the import was undone",
      expiresAt: "when an uncommitted import is cleared",
    },
  },
});

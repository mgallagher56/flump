import { MCP_NOTICE } from "@flump/finance-engine";
import { defineFlumpTool } from "../../define-tool.js";
import { batchIdSchema, importBatchResult, requireImports, toBatchResult } from "./common.js";

/** Reads back one of the user's import batches or change sets. Refs, codes and counts only. */
export const getImportStatus = defineFlumpTool({
  name: "get_import_status",
  title: "Import status",
  description:
    "The status of a batch staged with stage_import or stage_changes: staged (waiting for the user to review it in Flump, or for the rest of it while stillArriving is true), committed (the user saved it, with counts of rows saved, unchanged, skipped or in conflict), reverted (the user undid it) or expired (nothing from it was saved; discarded is true when the user chose to discard it, so do not stage it again unless they ask). Use it after sending the user to reviewUrl. It cannot save anything.",
  input: {
    batchId: batchIdSchema.describe("The batchId returned by stage_import or stage_changes"),
  },
  result: importBatchResult,
  async handler({ batchId }, ctx) {
    const batch = await requireImports(ctx).getImportStatus(ctx.token, batchId);
    return {
      result: toBatchResult(batch),
      provenance: { batch: "import_batches" },
      notice: MCP_NOTICE,
    };
  },
});

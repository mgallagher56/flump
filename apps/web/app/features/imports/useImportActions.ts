import { ImportBatchResponse, ImportPreviewResponse } from "@flump/api-contract";
import type {
  AccountMap,
  ImportBatch,
  ImportCommit,
  ImportPreview,
} from "@flump/finance-engine/imports";
import { useCallback, useMemo } from "react";
import { useRevalidator } from "react-router";
import { apiFetch } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";

/** The warnings the user confirmed before a change set commit. */
export interface CommitConfirmations {
  deletes?: boolean;
  businessDetails?: boolean;
  invoiceStatus?: boolean;
}

/** The `version` of the preview on screen; none from an older backend, whose commit refuses one. */
type SeenVersion = ImportPreview["version"];

const REFUSALS = ["import_changed", "import_still_arriving"] as const;

/** Why a commit was refused because of what the import held, or null for any other failure. */
export const arrivalRefusal = (error: unknown) =>
  error instanceof BackendError && error.status === 409
    ? (REFUSALS.find((code) => code === error.code) ?? null)
    : null;

export interface ImportActions {
  /** Dry run of the commit for this account map. Writes nothing. */
  preview: (accountMap: AccountMap, signal?: AbortSignal) => Promise<ImportPreview>;
  /** Commits under the web session, then reloads the route's data. */
  commit: (choices: ImportCommit, version: SeenVersion) => Promise<ImportBatch>;
  /** Dry run of a change set: each staged change and whether it can be saved now. */
  previewChanges: (signal?: AbortSignal) => Promise<ImportPreview>;
  /**
   * Commits the ticked changes of a change set, then reloads the route's data. `confirm.deletes`
   * is set only from the delete warning, and `confirm.businessDetails` and `confirm.invoiceStatus`
   * only from theirs; a 409 `import_conflict` writes nothing and is thrown.
   */
  commitChanges: (
    rows: Array<string>,
    confirm: CommitConfirmations,
    version: SeenVersion,
  ) => Promise<ImportBatch>;
  /** Batch-level undo, then reloads the route's data. */
  revert: () => Promise<ImportBatch>;
  /** Drops an open import without saving any of it, then reloads the route's data either way. */
  discard: () => Promise<ImportBatch>;
}

/**
 * Calls the import routes through the same-origin `/api` proxy, so they run under the user's web
 * session (an MCP token can stage but never commit, revert or discard). Failures throw `BackendError`.
 */
export function useImportActions(batchId: string): ImportActions {
  const revalidator = useRevalidator();
  const discard = useDiscardImport();
  return useMemo<ImportActions>(() => {
    const id = encodeURIComponent(batchId);
    return {
      preview: (accountMap, signal) =>
        apiFetch(`/imports/${id}/preview`, {
          method: "POST",
          schema: ImportPreviewResponse,
          body: { accountMap },
          signal,
        }),
      commit: async (choices, version) => {
        const body = { ...(version != null && { version }), ...choices };
        const done = await apiFetch(`/imports/${id}/commit`, {
          method: "POST",
          schema: ImportBatchResponse,
          body,
          timeoutMs: 60_000,
        });
        void revalidator.revalidate();
        return done;
      },
      previewChanges: (signal) =>
        apiFetch(`/imports/${id}/preview`, {
          method: "POST",
          schema: ImportPreviewResponse,
          body: {},
          signal,
        }),
      commitChanges: async (rows, confirm, version) => {
        const done = await apiFetch(`/imports/${id}/commit`, {
          method: "POST",
          schema: ImportBatchResponse,
          body: {
            ...(version != null && { version }),
            rows,
            ...(confirm.deletes === true && { confirmDeletes: true }),
            ...(confirm.businessDetails === true && { confirmBusinessDetails: true }),
            ...(confirm.invoiceStatus === true && { confirmInvoiceStatus: true }),
          },
          timeoutMs: 60_000,
        });
        void revalidator.revalidate();
        return done;
      },
      revert: async () => {
        const done = await apiFetch(`/imports/${id}/revert`, {
          method: "POST",
          schema: ImportBatchResponse,
          body: {},
          timeoutMs: 60_000,
        });
        void revalidator.revalidate();
        return done;
      },
      discard: () => discard(batchId),
    };
  }, [batchId, discard, revalidator]);
}

/** Drops an open import without saving any of it, then reloads the route's data either way. */
export function useDiscardImport(): (batchId: string) => Promise<ImportBatch> {
  const revalidator = useRevalidator();
  return useCallback(
    async (batchId) => {
      try {
        return await apiFetch(`/imports/${encodeURIComponent(batchId)}/discard`, {
          method: "POST",
          schema: ImportBatchResponse,
          body: {},
          timeoutMs: 60_000,
        });
      } finally {
        // A refusal means it was saved or cleared elsewhere, so the page shows what it is now.
        void revalidator.revalidate();
      }
    },
    [revalidator],
  );
}

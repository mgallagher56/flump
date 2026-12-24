/**
 * The imports behind the Imports screens (E12 Imports PR 2b): the same `/v1` routes web's
 * `loadImportReview` and `useImportActions` call. A staged import is accounts and month-end
 * balances, or a change set (adds, edits and deletes) that an AI connection prepared; nothing is
 * written until the person commits it here, under their own session (an MCP token can stage but
 * never commit or revert).
 *
 * Reads: `GET /imports` (every page, following `X-Next-Cursor` as the tax records do) and one
 * import with its first dry run and the accounts it can map to. Writes: `POST /imports/:id/preview`,
 * `/commit`, `/revert` and `/discard`, each body parsed by the contract's strict request schema before it is
 * sent. After a commit or an undo every read the change can touch is read again: accounts, balances,
 * the budget, tax records, the work log, invoices, retirement and the profile, as web's
 * revalidation does.
 *
 * Never sealed for offline (nothing here is in the offline cache): offline, `enabled: false` sends
 * nothing and the screens show their Offline state. A read is loose at the top: unknown fields are
 * ignored (older and newer backends).
 */
import { BackendError, isAreaClosed, MAX_PAGES } from "@flump/api-client";
import type { ApiClient, ContractSchema } from "@flump/api-client";
import {
  AccountWithDetailsDto,
  CommitImportRequest,
  DiscardImportRequest,
  ImportBatchResponse,
  ImportPreviewResponse,
  PreviewImportRequest,
  RevertImportRequest,
} from "@flump/api-contract";
import { splitClosedAccounts } from "@flump/finance-engine/check-in";
import { initialAccountMap } from "@flump/finance-engine/imports";
import type {
  AccountMap,
  ExistingAccount,
  ImportBatch,
  ImportCommit,
  ImportPreview,
  ImportStatus,
} from "@flump/finance-engine/imports";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useApi, useImportWriteApi } from "./ApiProvider";
import type { RolloutFeatures } from "./features";
import { queryKeys } from "./queryKeys";

/** Committing or undoing a big change set can take the server a while: web's 60 seconds. */
export const IMPORT_WRITE_TIMEOUT_MS = 60_000;

const BatchRow = ImportBatchResponse.loose();
const BatchPage = BatchRow.array();
const PreviewBody = ImportPreviewResponse.loose();
const ExistingAccountPage = AccountWithDetailsDto.pick({
  id: true,
  name: true,
  type: true,
  closedOn: true,
})
  .loose()
  .array();

/** Thrown when there is no API client (a misconfigured build): reads as any load failure. */
class NoApiClientError extends Error {
  constructor() {
    super("No API client");
    this.name = "NoApiClientError";
  }
}

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new NoApiClientError();
  }
  return api;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a route's `id` can be an import's (the backend takes a UUID only). */
export const isImportId = (id: string | undefined): id is string =>
  id !== undefined && UUID.test(id);

/** Every page of a list, following `X-Next-Cursor`; a failed page fails the whole read. */
async function fetchAllPages<T>(
  api: ApiClient | null,
  path: string,
  schema: ContractSchema<Array<T>>,
  query: Record<string, string>,
  signal?: AbortSignal,
): Promise<Array<T>> {
  const rows: Array<T> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result: { data: Array<T>; nextCursor: string | null } = await need(api).requestPage(
      path,
      {
        schema,
        signal,
        query: cursor ? { ...query, cursor } : query,
      },
    );
    rows.push(...result.data);
    cursor = result.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  throw new BackendError("bad-response", path);
}

/** The person's imports, newest first, every page. */
const fetchImports = (api: ApiClient | null, signal?: AbortSignal): Promise<Array<ImportBatch>> =>
  fetchAllPages<ImportBatch>(api, "/imports", BatchPage, {}, signal);

/** What one import's review needs: the batch, its first dry run (open batches) and the accounts. */
export interface ImportReviewData {
  batch: ImportBatch;
  /** The dry run for the suggested account map; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  existingAccounts: Array<ExistingAccount>;
}

/** `POST /imports/:id/preview`. A change set takes no account map (the backend refuses one). */
async function previewRequest(
  api: ApiClient | null,
  id: string,
  accountMap: AccountMap | undefined,
  signal?: AbortSignal,
): Promise<ImportPreview> {
  const body = PreviewImportRequest.parse(accountMap === undefined ? {} : { accountMap });
  return need(api).request(`/imports/${encodeURIComponent(id)}/preview`, {
    method: "POST",
    body,
    schema: PreviewBody,
    signal,
  });
}

/**
 * One import for review, as web's `loadImportReview`: for an open import it runs the dry run twice
 * at most (once to get the suggested matches, then again with them) so the screen opens on the
 * suggested mapping; for a change set once, with no map. A 409 means the batch expired or was
 * committed since it was read: its current state is read again and shown.
 */
async function fetchImportReview(
  api: ApiClient | null,
  id: string,
  signal?: AbortSignal,
): Promise<ImportReviewData> {
  if (!isImportId(id)) {
    throw new BackendError("not-found", "/imports/:id");
  }
  const safeId = encodeURIComponent(id);
  const readBatch = (): Promise<ImportBatch> =>
    need(api).request(`/imports/${safeId}`, { schema: BatchRow, signal });
  const [batch, accounts] = await Promise.all([
    readBatch(),
    fetchAllPages(api, "/accounts", ExistingAccountPage, { details: "none" }, signal),
  ]);
  // Closed accounts take no new balances, so they are not offered.
  const existingAccounts = splitClosedAccounts(accounts).open.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
  }));
  if (batch.status !== "staged") {
    return { batch, initialPreview: null, existingAccounts };
  }
  try {
    if (batch.mode === "changes") {
      return {
        batch,
        initialPreview: await previewRequest(api, id, undefined, signal),
        existingAccounts,
      };
    }
    let initialPreview = await previewRequest(api, id, {}, signal);
    const map = initialAccountMap(initialPreview.accounts);
    if (Object.values(map).some((v) => v !== null)) {
      initialPreview = await previewRequest(api, id, map, signal);
    }
    return { batch, initialPreview, existingAccounts };
  } catch (error) {
    if (error instanceof BackendError && error.status === 409) {
      return { batch: await readBatch(), initialPreview: null, existingAccounts };
    }
    throw error;
  }
}

interface ReadResult<T> {
  data?: T;
  error: Error | null;
  isFetching: boolean;
  isError: boolean;
  refetch: () => Promise<object>;
}

/** The person's imports. `enabled: false` (offline) sends nothing. */
export function useImportsQuery({ enabled = true }: { enabled?: boolean } = {}): ReadResult<
  Array<ImportBatch>
> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.importList(),
    queryFn: ({ signal }) => fetchImports(api, signal),
    enabled,
  });
}

/** How many imports wait for the person's review. None when that cannot be read. */
export function useWaitingImports({
  features,
  online,
  early = false,
}: {
  /** Nothing is read until Imports is known to be open to the person, unless `early`. */
  features: RolloutFeatures | undefined;
  online: boolean;
  early?: boolean;
}): {
  waiting: number;
  unread: boolean;
  refresh: () => Promise<void>;
} {
  const open = online && (features?.includes("imports") ?? false);
  const enabled = open || (online && early && !features);
  const { data, refetch, isError } = useImportsQuery({ enabled });
  return {
    unread: enabled && data === undefined && !isError,
    waiting: open ? (data ?? []).filter((b) => b.status === "staged").length : 0,
    refresh: async () => {
      if (enabled) {
        await refetch();
      }
    },
  };
}

/**
 * One import for review. Read once and held while the screen is open: a refocus never reads it
 * again, which would send the dry run again under ticks the person has made. It is dropped when the
 * screen closes, so opening it again starts from what the server says now.
 */
export function useImportReviewQuery(
  id: string,
  { enabled = true }: { enabled?: boolean } = {},
): ReadResult<ImportReviewData> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.importReview(id),
    queryFn: ({ signal }) => fetchImportReview(api, id, signal),
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

/** The warnings the person confirmed before a change set commit. */
export interface CommitConfirmations {
  deletes?: boolean;
  businessDetails?: boolean;
  invoiceStatus?: boolean;
}

/** The `version` of the preview on screen; none from an older backend, whose commit refuses one. */
type SeenVersion = ImportPreview["version"];
const seen = (version: SeenVersion) => (version == null ? {} : { version });

const REFUSALS = ["import_changed", "import_still_arriving"] as const;

/** A plan limit refused the save: nothing was written, and unticking some lets the rest save. */
export const isPlanLimit = (error: unknown) =>
  error instanceof BackendError && error.code === "plan_limit_reached";

/** Why a commit was refused because of what the import held, or null for any other failure. */
export const arrivalRefusal = (error: unknown) =>
  error instanceof BackendError && error.status === 409
    ? (REFUSALS.find((code) => code === error.code) ?? null)
    : null;

/** The status each write leaves the batch in. */
const STATUS_AFTER = { commit: "committed", revert: "reverted", discard: "expired" } as const;

export interface ImportActions {
  /** Dry run of the commit for this account map. Writes nothing. */
  preview: (accountMap: AccountMap, signal?: AbortSignal) => Promise<ImportPreview>;
  /** Commits an import, then reads again what it can have changed. */
  commit: (choices: ImportCommit, version: SeenVersion) => Promise<ImportBatch>;
  /** Dry run of a change set: each staged change and whether it can be saved now. */
  previewChanges: (signal?: AbortSignal) => Promise<ImportPreview>;
  /**
   * Commits the ticked changes of a change set. `confirm.deletes` is set only from the delete
   * warning, and `confirm.businessDetails` and `confirm.invoiceStatus` only from theirs; a 409
   * `import_conflict` writes nothing and is thrown.
   */
  commitChanges: (
    rows: Array<string>,
    confirm: CommitConfirmations,
    version: SeenVersion,
  ) => Promise<ImportBatch>;
  /** Batch-level undo, then reads again what it can have changed. */
  revert: () => Promise<ImportBatch>;
  /** Drops an open import without saving any of it, then reads the list again. */
  discard: () => Promise<ImportBatch>;
}

/**
 * Every read a commit or an undo can touch, by the kind of record a change set can change: work
 * log, Self Assessment records, budget, draft invoices and their settings, accounts, month-end
 * balances (the accounts' history and the check-ins), savings goals, the retirement plan and the
 * profile. The imports themselves too: the list and the batch's status.
 */
function staleAfterChange(queryClient: QueryClient) {
  for (const queryKey of [
    queryKeys.accounts(),
    queryKeys.accountDetails(),
    queryKeys.checkIns(),
    queryKeys.accountGoals(),
    queryKeys.budgetEntries(),
    queryKeys.taxRecords(),
    queryKeys.workLogs(),
    queryKeys.invoices(),
    queryKeys.invoicingSettings(),
    queryKeys.retirementPlan(),
    queryKeys.userProfile(),
    queryKeys.importList(),
  ]) {
    void queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
  }
}

/**
 * The import routes for one batch. A commit and an undo write the batch the server answers into the
 * review's cache and read the rest again; a failure throws the `BackendError` and changes nothing.
 */
export function useImportActions(batchId: string): ImportActions {
  const api = useApi();
  const writeApi = useImportWriteApi();
  const queryClient = useQueryClient();
  return useMemo<ImportActions>(() => {
    const id = encodeURIComponent(batchId);
    const done = (batch: ImportBatch): ImportBatch => {
      queryClient.setQueryData<ImportReviewData | undefined>(
        queryKeys.importReview(batchId),
        (data) => (data ? { ...data, batch, initialPreview: null } : data),
      );
      staleAfterChange(queryClient);
      return batch;
    };
    // After a write that failed with no clear answer (a timeout, a lost connection, a server error),
    // the save may still have landed: read the batch again. Landed shows as done; still as it was
    // before, or unreadable, is the failure.
    const landed = async (error: unknown, status: ImportStatus): Promise<ImportBatch> => {
      if (isImportConflict(error) || arrivalRefusal(error) !== null) {
        throw error;
      }
      let batch: ImportBatch;
      try {
        batch = await need(api).request(`/imports/${id}`, { schema: BatchRow });
      } catch {
        throw error;
      }
      if (batch.status !== status) {
        throw error;
      }
      return done(batch);
    };
    const send = async (path: keyof typeof STATUS_AFTER, body: unknown) => {
      const client = need(writeApi);
      let batch: ImportBatch;
      try {
        batch = await client.request(`/imports/${id}/${path}`, {
          method: "POST",
          body,
          schema: BatchRow,
        });
      } catch (error) {
        return landed(error, STATUS_AFTER[path]);
      }
      return done(batch);
    };
    return {
      preview: (accountMap, signal) => previewRequest(api, batchId, accountMap, signal),
      commit: async (choices, version) =>
        send("commit", CommitImportRequest.parse({ ...seen(version), ...choices })),
      previewChanges: (signal) => previewRequest(api, batchId, undefined, signal),
      commitChanges: async (rows, confirm, version) =>
        send(
          "commit",
          CommitImportRequest.parse({
            ...seen(version),
            rows,
            ...(confirm.deletes === true && { confirmDeletes: true }),
            ...(confirm.businessDetails === true && { confirmBusinessDetails: true }),
            ...(confirm.invoiceStatus === true && { confirmInvoiceStatus: true }),
          }),
        ),
      revert: async () => send("revert", RevertImportRequest.parse({})),
      discard: async () => send("discard", DiscardImportRequest.parse({})),
    };
  }, [api, writeApi, batchId, queryClient]);
}

/** A 409 `import_conflict`: a record changed since the page opened, nothing was written. */
export const isImportConflict = (error: unknown) =>
  error instanceof BackendError && error.status === 409 && error.code === "import_conflict";

/** Refused as an area is off for the person (Imports, or Mortgage for an import that adds one). */
export const isImportAreaClosed = (error: unknown): boolean => isAreaClosed(error);

/** The import is not there: a 404, or an id that is no import's (nothing was sent for it). */
export const isImportNotFound = (error: unknown) =>
  error instanceof BackendError && error.kind === "not-found";

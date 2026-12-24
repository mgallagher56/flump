/**
 * Work log and invoicing reads and writes (E12 S23 PRs B2, C and D):
 * `GET /invoicing/settings`, `GET /work-logs`, `GET /invoices`; the settings write
 * `PATCH /invoicing/settings`; work log writes
 * `POST /work-logs`, `PATCH /work-logs/:id`, `DELETE /work-logs/:id`; and invoice writes
 * `POST /invoices`, `PATCH /invoices/:id`, `DELETE /invoices/:id` and
 * `POST /invoices/:id/issue`, `/mark-paid`, `/change-paid-date`, `/mark-unpaid`, `/void`,
 * `/restore-draft`, `/sync-to-tax`.
 *
 * List endpoints return `{ entries | invoices, nextCursor }` with `X-Next-Cursor`. Both reads
 * follow every page to the end; any failed page or mismatched cursor fails the whole read (a
 * partial list is never shown).
 *
 * The work log list joins the sealed offline cache as an optional read (owner, 11 December 2026,
 * overriding S23 ruling 6 for it alone), so it can be read, added to and changed offline: those
 * two writes are kept on the phone and sent once Flump answers (`outbox.ts`). The invoices and the
 * invoicing settings stay off the device (ruling 6), and their writes, like a work log delete,
 * need a connection.
 */
import { BackendError, isAreaClosed, MAX_PAGES } from "@flump/api-client";
import type { ApiClient, ContractIssue, ContractParseResult } from "@flump/api-client";
import {
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  DeleteInvoiceResponse,
  DeleteWorkLogEntryResponse,
  InvoiceDto,
  InvoiceLineDto,
  InvoiceListResponse,
  InvoiceResponse,
  IssueInvoiceRequest,
  MarkInvoicePaidRequest,
  MarkInvoiceUnpaidRequest,
  RestoreInvoiceToDraftRequest,
  SyncInvoiceToTaxRequest,
  UpdateInvoiceRequest,
  VoidInvoiceRequest,
  InvoicingSettingsDto,
  InvoicingSettingsResponse,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  WorkLogEntryDto,
  WorkLogEntryListResponse,
  WorkLogEntryResponse,
} from "@flump/api-contract";
import { shownInvoiceRefusal } from "@flump/finance-engine/invoicing";
import type {
  CreateInvoicePayload,
  CreateWorkLogPayload,
  UpdateInvoicePayload,
  UpdateInvoicingSettingsPayload,
  UpdateWorkLogPayload,
} from "@flump/finance-engine/invoicing";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi } from "./ApiProvider";
import { cannotReach, fieldValues, isLocalRow, localRowId, valuesReplaced } from "./outbox";
import type { Outbox } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";

// ---------------------------------------------------------------------------
// Loose response schemas (forward/backward compatible across backend versions)
// ---------------------------------------------------------------------------

const AppInvoicingSettingsFields = InvoicingSettingsDto.pick({
  id: true,
  defaultHourlyRate: true,
  businessName: true,
  businessAddress: true,
  businessEmail: true,
  vatNumber: true,
  invoicePrefix: true,
  nextInvoiceSequence: true,
  defaultPaymentTermsDays: true,
  createdAt: true,
  updatedAt: true,
})
  .partial()
  .required({
    invoicePrefix: true,
    nextInvoiceSequence: true,
    defaultPaymentTermsDays: true,
  });
const AppInvoicingSettingsRow = AppInvoicingSettingsFields.loose();
const AppInvoicingSettingsEnvelope = InvoicingSettingsResponse.extend({
  settings: AppInvoicingSettingsRow,
}).loose();
type AppInvoicingSettingsRow = ReturnType<typeof AppInvoicingSettingsFields.parse>;

export type AppInvoicingSettings = Omit<
  AppInvoicingSettingsRow,
  | "id"
  | "defaultHourlyRate"
  | "businessName"
  | "businessAddress"
  | "businessEmail"
  | "vatNumber"
  | "createdAt"
  | "updatedAt"
> & {
  id: string | null;
  defaultHourlyRate: number | null;
  businessName: string | null;
  businessAddress: string | null;
  businessEmail: string | null;
  vatNumber: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  /**
   * Settings never saved: the server answered its defaults with `id` and `updatedAt` both present
   * and null. Decided from the row as it came, before blanks are filled in: a missing field is not
   * "never saved", so a saved row with an unreadable version is never sent without `If-Match`.
   */
  neverSaved: boolean;
};

const asSettings = (row: AppInvoicingSettingsRow): AppInvoicingSettings => ({
  ...row,
  id: row.id ?? null,
  defaultHourlyRate: row.defaultHourlyRate ?? null,
  businessName: row.businessName ?? null,
  businessAddress: row.businessAddress ?? null,
  businessEmail: row.businessEmail ?? null,
  vatNumber: row.vatNumber ?? null,
  createdAt: row.createdAt ?? null,
  updatedAt: row.updatedAt ?? null,
  neverSaved: row.id === null && row.updatedAt === null,
});

const AppWorkLogEntryFields = WorkLogEntryDto.pick({
  id: true,
  date: true,
  description: true,
  hoursWorked: true,
  hourlyRate: true,
  amount: true,
  clientName: true,
  incomeSource: true,
  invoiceId: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
})
  .partial()
  .required({
    id: true,
    date: true,
    description: true,
    hoursWorked: true,
    hourlyRate: true,
    amount: true,
  });
const AppWorkLogEntryRow = AppWorkLogEntryFields.loose();
const AppWorkLogEntryEnvelope = WorkLogEntryResponse.extend({
  entry: AppWorkLogEntryRow,
}).loose();
type AppWorkLogEntryRow = ReturnType<typeof AppWorkLogEntryFields.parse>;

export type AppWorkLogEntry = Omit<AppWorkLogEntryRow, "clientName" | "invoiceId" | "notes"> & {
  clientName: string | null;
  invoiceId: string | null;
  notes: string | null;
};

const asWorkLogEntry = (row: AppWorkLogEntryRow): AppWorkLogEntry => ({
  ...row,
  clientName: row.clientName ?? null,
  invoiceId: row.invoiceId ?? null,
  notes: row.notes ?? null,
});

/**
 * The work log list as the sealed offline cache keeps it (`offlineCache.ts`): the rows the app
 * reads, any other field dropped, read back as the live read gives them.
 */
export const AppWorkLogEntryList = AppWorkLogEntryFields.strip()
  .array()
  .transform((rows) => rows.map(asWorkLogEntry));

const AppInvoiceFields = InvoiceDto.pick({
  id: true,
  invoiceNumber: true,
  status: true,
  clientName: true,
  clientEmail: true,
  clientAddress: true,
  issueDate: true,
  dueDate: true,
  paidDate: true,
  taxYear: true,
  lineCount: true,
  totalHours: true,
  subtotal: true,
  vatRatePct: true,
  vatAmount: true,
  total: true,
  notes: true,
  taxRecordId: true,
  createdAt: true,
  updatedAt: true,
})
  .extend({
    entries: AppWorkLogEntryRow.array(),
    voidedLines: InvoiceLineDto.loose().array().nullable(),
  })
  .partial()
  .required({
    id: true,
    invoiceNumber: true,
    status: true,
    clientName: true,
    issueDate: true,
    dueDate: true,
    taxYear: true,
    lineCount: true,
    totalHours: true,
    subtotal: true,
    vatAmount: true,
    total: true,
  });
const AppInvoiceRow = AppInvoiceFields.loose();
const AppInvoiceEnvelope = InvoiceResponse.extend({ invoice: AppInvoiceRow }).loose();
type AppInvoiceRow = ReturnType<typeof AppInvoiceFields.parse>;

export type AppInvoice = Omit<
  AppInvoiceRow,
  | "clientEmail"
  | "clientAddress"
  | "paidDate"
  | "vatRatePct"
  | "notes"
  | "taxRecordId"
  | "voidedLines"
  | "entries"
> & {
  clientEmail: string | null;
  clientAddress: string | null;
  paidDate: string | null;
  vatRatePct: number | null;
  notes: string | null;
  taxRecordId: string | null;
  /** A void invoice's lines as they were; null on any other, or when they were not kept. */
  voidedLines: NonNullable<AppInvoiceRow["voidedLines"]> | null;
  entries: Array<AppWorkLogEntry>;
};

const asInvoice = (row: AppInvoiceRow): AppInvoice => ({
  ...row,
  clientEmail: row.clientEmail ?? null,
  clientAddress: row.clientAddress ?? null,
  paidDate: row.paidDate ?? null,
  vatRatePct: row.vatRatePct ?? null,
  notes: row.notes ?? null,
  taxRecordId: row.taxRecordId ?? null,
  voidedLines: row.voidedLines ?? null,
  entries: (row.entries ?? []).map(asWorkLogEntry),
});

// ---------------------------------------------------------------------------
// Envelope pagination adapter for `api.requestPage`
// ---------------------------------------------------------------------------

interface AdaptedPage<Row> {
  items: ReadonlyArray<Row>;
  bodyNextCursor: string | null;
}

interface EnvelopeSchema<Env> {
  parse(u: unknown): Env;
  safeParse(
    u: unknown,
  ):
    | { success: true; data: Env }
    | { success: false; error: { issues: ReadonlyArray<ContractIssue> } };
}

function envelopePageAdapter<Row, Env extends { nextCursor?: string | null }>(
  schema: EnvelopeSchema<Env>,
  itemsOf: (env: Env) => ReadonlyArray<Row>,
) {
  const wrap = (env: Env): Array<AdaptedPage<Row>> => [
    { items: itemsOf(env), bodyNextCursor: env.nextCursor ?? null },
  ];
  return {
    parse: (u: unknown) => wrap(schema.parse(u)),
    safeParse: (u: unknown): ContractParseResult<Array<AdaptedPage<Row>>> => {
      const parsed = schema.safeParse(u);
      return parsed.success ? { success: true, data: wrap(parsed.data) } : parsed;
    },
  };
}

const WorkLogPageSchema = WorkLogEntryListResponse.extend({
  entries: AppWorkLogEntryRow.array(),
  nextCursor: WorkLogEntryListResponse.shape.nextCursor.optional(),
}).loose();
const WorkLogPageAdapter = envelopePageAdapter(WorkLogPageSchema, (env) => env.entries);

const InvoicePageSchema = InvoiceListResponse.extend({
  invoices: AppInvoiceRow.array(),
  nextCursor: InvoiceListResponse.shape.nextCursor.optional(),
}).loose();
const InvoicePageAdapter = envelopePageAdapter(InvoicePageSchema, (env) => env.invoices);

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

async function fetchAllEnvelopePages<Row, Out>(
  api: ApiClient | null,
  path: string,
  adapter: ReturnType<typeof envelopePageAdapter<Row, { nextCursor?: string | null }>>,
  mapRow: (row: Row) => Out,
  signal?: AbortSignal,
): Promise<Array<Out>> {
  const rows: Array<Out> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result: { data: Array<AdaptedPage<Row>>; nextCursor: string | null } = await need(
      api,
    ).requestPage<AdaptedPage<Row>>(path, {
      schema: adapter,
      signal,
      ...(cursor && { query: { cursor } }),
    });
    const [pageData] = result.data;
    if (!pageData) {
      throw new BackendError("bad-response", path);
    }
    rows.push(...pageData.items.map(mapRow));
    cursor = result.nextCursor;
    // The header leads; a body cursor that disagrees with it (or stands alone) fails the read.
    if (pageData.bodyNextCursor !== null && pageData.bodyNextCursor !== cursor) {
      throw new BackendError("bad-response", path);
    }
    if (!cursor) {
      return rows;
    }
  }
  throw new BackendError("bad-response", path);
}

// ---------------------------------------------------------------------------
// Reads and queries
// ---------------------------------------------------------------------------

async function fetchInvoicingSettings(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<AppInvoicingSettings> {
  const res = await need(api).request("/invoicing/settings", {
    schema: AppInvoicingSettingsEnvelope,
    signal,
  });
  return asSettings(res.settings);
}

/** `GET /work-logs`, every page. */
export async function fetchAllWorkLogs(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<AppWorkLogEntry>> {
  return fetchAllEnvelopePages(api, "/work-logs", WorkLogPageAdapter, asWorkLogEntry, signal);
}

/** `POST /work-logs` under the caller's key, so a send whose answer was lost is never saved twice. */
export async function createWorkLogEntry(
  api: ApiClient | null,
  body: CreateWorkLogEntryRequest,
  idempotencyKey: string,
): Promise<AppWorkLogEntry> {
  const saved = await need(api).request("/work-logs", {
    method: "POST",
    body: CreateWorkLogEntryRequest.parse(body),
    schema: AppWorkLogEntryEnvelope,
    idempotencyKey,
  });
  return asWorkLogEntry(saved.entry);
}

/**
 * `PATCH /work-logs/:id` with `If-Match` for the version read. Never sent without one: a version
 * that is missing or not a date throws before anything leaves the phone.
 */
export async function patchWorkLogEntry(
  api: ApiClient | null,
  id: string,
  body: UpdateWorkLogEntryRequest,
  updatedAt: string | null | undefined,
): Promise<AppWorkLogEntry> {
  const ifMatch = ifMatchFor(updatedAt);
  if (!ifMatch) {
    throw new Error("A work log change is never sent without the version it was made against");
  }
  const saved = await need(api).request(`/work-logs/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: UpdateWorkLogEntryRequest.parse(body),
    schema: AppWorkLogEntryEnvelope,
    ifMatch,
  });
  return asWorkLogEntry(saved.entry);
}

async function fetchAllInvoices(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<AppInvoice>> {
  return fetchAllEnvelopePages(api, "/invoices", InvoicePageAdapter, asInvoice, signal);
}

export function useInvoicingSettingsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.invoicingSettings(),
    queryFn: ({ signal }) => fetchInvoicingSettings(api, signal),
    enabled,
  });
}

export function useWorkLogsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.workLogs(),
    queryFn: ({ signal }) => fetchAllWorkLogs(api, signal),
    enabled,
  });
}

/**
 * What the Work log page tells `OfflineReading` about its list (as `usePlanReading` does for the
 * plan): whether one is held, the time Flump sent it, and the way to drop it once it is past 7
 * days, so only this page shows `Offline`. It reads nothing itself.
 */
export function useWorkLogReading() {
  const workLogs = useWorkLogsQuery({ enabled: false });
  const queryClient = useQueryClient();
  const held = workLogs.data !== undefined;
  const onOwnTooOld = useCallback(() => {
    queryClient.removeQueries({ queryKey: queryKeys.workLogs(), exact: true });
  }, [queryClient]);
  return {
    readable: held,
    ownSavedAt: held ? workLogs.dataUpdatedAt : null,
    onOwnTooOld,
  };
}

export function useInvoicesQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.invoices(),
    queryFn: ({ signal }) => fetchAllInvoices(api, signal),
    enabled,
  });
}

// ---------------------------------------------------------------------------
// Work log writes (POST, PATCH, DELETE)
// ---------------------------------------------------------------------------

/**
 * How an invoicing write ended:
 * - `saved`: persisted and affected queries invalidated
 * - `kept`: a work log add or change kept on the phone and shown, to send when Flump answers
 *   (offline, or Flump could not be reached)
 * - `conflict`: 412 stale If-Match; affected queries reloaded
 * - `refused`: 409 state rule, 400 server refusal or 404 (the row is gone), or an edit or delete
 *   with no `updatedAt` to send as If-Match (never sent); affected queries reloaded either way
 * - `invalid`: the contract's strict request schema refused the payload; nothing sent or reloaded
 * - `failed`: outcome unknown (network, timeout, 5xx, or a POST whose key is busy or reused); the
 *   write may have landed, so affected queries are read again in the background
 */
export type InvoicingWriteResult = "saved" | "kept" | "conflict" | "refused" | "invalid" | "failed";

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;
/** A definite "no": a state rule (409), a refused body (400) or a row that is gone (404). */
const isRefusal = (error: unknown) =>
  error instanceof BackendError &&
  (error.status === 409 ||
    error.status === 400 ||
    // A closed area (rollout flags) is not a gone row: nothing about the change is wrong.
    (error.status === 404 && !isAreaClosed(error)));
/** A 409 on POST is the idempotency guard (same key still running), not a refusal. */
const isBusyKey = (error: unknown) => error instanceof BackendError && error.status === 409;

export interface WorkLogWrites {
  add(payload: CreateWorkLogPayload, idempotencyKey: string): Promise<InvoicingWriteResult>;
  update(id: string, payload: UpdateWorkLogPayload): Promise<InvoicingWriteResult>;
  remove(id: string): Promise<InvoicingWriteResult>;
}

/**
 * Work log mutations for S23 PR B2. Every payload is parsed by the contract's strict request
 * schema before sending; `POST` carries a caller-provided idempotency key; `PATCH` and `DELETE`
 * carry `If-Match` from the cached entry's `updatedAt` and are never sent without it. After any
 * write (or conflict/refusal), affected keys are read again.
 */
export function useWorkLogWrites(): WorkLogWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const later = outbox?.offline ? outbox.outbox : null;

  const refreshWorkLogs = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.workLogs() }).catch(() => undefined),
    [queryClient],
  );

  const refreshWorkLogsAndInvoices = useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.workLogs() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.invoices() }),
      ])
        .then(() => undefined)
        .catch(() => undefined),
    [queryClient],
  );

  // The read schema keeps `updatedAt` optional so an older backend still lists entries; a row
  // without one cannot be edited or deleted, since PATCH and DELETE never go without If-Match.
  const ifMatchOf = useCallback(
    (id: string) =>
      ifMatchFor(
        queryClient
          .getQueryData<Array<AppWorkLogEntry>>(queryKeys.workLogs())
          ?.find((row) => row.id === id)?.updatedAt,
      ),
    [queryClient],
  );

  const handleWriteError = useCallback(
    async (error: unknown): Promise<InvoicingWriteResult> => {
      if (isConflict(error)) {
        await refreshWorkLogsAndInvoices();
        return "conflict";
      }
      if (isRefusal(error)) {
        await refreshWorkLogsAndInvoices();
        return "refused";
      }
      return "failed";
    },
    [refreshWorkLogsAndInvoices],
  );

  /** An edit or delete whose outcome is unknown may have landed: the lists are read again. */
  const failedRefreshes = useCallback(
    (result: InvoicingWriteResult): InvoicingWriteResult => {
      if (result === "failed") {
        void refreshWorkLogsAndInvoices();
      }
      return result;
    },
    [refreshWorkLogsAndInvoices],
  );

  const add = useCallback(
    async (
      payload: CreateWorkLogPayload,
      idempotencyKey: string,
    ): Promise<InvoicingWriteResult> => {
      const parsed = CreateWorkLogEntryRequest.safeParse(payload);
      if (!parsed.success) {
        return "invalid";
      }
      // Kept under the sheet's own key, so the add is sent once however often it is tried;
      // `sentAt` when a send already left the phone, so it is replayed under that key.
      const keep = async (queue: Outbox, sentAt?: number): Promise<InvoicingWriteResult> => {
        try {
          await queue.add({
            id: idempotencyKey,
            kind: "workLog.add",
            target: localRowId(idempotencyKey),
            body: parsed.data,
            idempotencyKey,
            ...(sentAt !== undefined && { sentAt }),
          });
          return "kept";
        } catch {
          return "failed";
        }
      };
      if (later) {
        return keep(later);
      }
      const sentAt = Date.now();
      try {
        await need(api).request("/work-logs", {
          method: "POST",
          body: parsed.data,
          schema: AppWorkLogEntryEnvelope,
          idempotencyKey,
        });
        await refreshWorkLogs();
        return "saved";
      } catch (error) {
        // Flump could not be reached (the network may be up): kept to send when it answers.
        if (outbox && cannotReach(error)) {
          return keep(outbox.outbox, sentAt);
        }
        const result = isBusyKey(error) ? "failed" : await handleWriteError(error);
        if (result === "failed") {
          // A POST that timed out may still have landed on the server.
          void refreshWorkLogs();
        }
        return result;
      }
    },
    [api, handleWriteError, later, outbox, refreshWorkLogs],
  );

  const update = useCallback(
    async (id: string, payload: UpdateWorkLogPayload): Promise<InvoicingWriteResult> => {
      const parsed = UpdateWorkLogEntryRequest.safeParse(payload);
      if (!parsed.success) {
        return "invalid";
      }
      // Offline, or an entry added offline and not yet given its id, or one with a change still
      // waiting: kept on the phone and sent in turn, never under a local id, never overtaking.
      const queue =
        later ?? (outbox && (isLocalRow(id) || outbox.outbox.waitsFor(id)) ? outbox.outbox : null);
      const keep = async (into: Outbox): Promise<InvoicingWriteResult> => {
        const current = queryClient
          .getQueryData<Array<AppWorkLogEntry>>(queryKeys.workLogs())
          ?.find((row) => row.id === id);
        // As online: a change is never made without the version it is made against.
        if (!isLocalRow(id) && !ifMatchFor(current?.updatedAt)) {
          return "refused";
        }
        try {
          await into.update({
            kind: "workLog.update",
            target: id,
            body: parsed.data,
            base: valuesReplaced(fieldValues(current), parsed.data),
            version: current?.updatedAt ?? null,
          });
        } catch {
          return "failed";
        }
        return "kept";
      };
      if (queue) {
        const result = await keep(queue);
        if (result === "kept" && !later) {
          void queue.flush();
        }
        return result;
      }
      const ifMatch = ifMatchOf(id);
      if (!ifMatch) {
        await refreshWorkLogsAndInvoices();
        return "refused";
      }
      try {
        await need(api).request(`/work-logs/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: parsed.data,
          schema: AppWorkLogEntryEnvelope,
          ifMatch,
        });
        await refreshWorkLogs();
        return "saved";
      } catch (error) {
        // Flump could not be reached (the network may be up): kept with the version sent, so a
        // change whose answer was lost merges as already there.
        if (outbox && cannotReach(error)) {
          return keep(outbox.outbox);
        }
        return failedRefreshes(await handleWriteError(error));
      }
    },
    [
      api,
      failedRefreshes,
      handleWriteError,
      ifMatchOf,
      later,
      outbox,
      queryClient,
      refreshWorkLogs,
      refreshWorkLogsAndInvoices,
    ],
  );

  const remove = useCallback(
    async (id: string): Promise<InvoicingWriteResult> => {
      const ifMatch = ifMatchOf(id);
      if (!ifMatch) {
        await refreshWorkLogsAndInvoices();
        return "refused";
      }
      try {
        await need(api).request(`/work-logs/${encodeURIComponent(id)}`, {
          method: "DELETE",
          schema: DeleteWorkLogEntryResponse.loose(),
          allowEmpty: true,
          ifMatch,
        });
        // A change to it still waiting has nothing left to change.
        await outbox?.outbox.forget(id);
        await refreshWorkLogs();
        return "saved";
      } catch (error) {
        return failedRefreshes(await handleWriteError(error));
      }
    },
    [
      api,
      failedRefreshes,
      handleWriteError,
      ifMatchOf,
      outbox,
      refreshWorkLogs,
      refreshWorkLogsAndInvoices,
    ],
  );

  return { add, update, remove };
}

// ---------------------------------------------------------------------------
// Invoice writes (POST, PATCH, DELETE and the four transitions)
// ---------------------------------------------------------------------------

export interface InvoiceWrites {
  create(payload: CreateInvoicePayload, idempotencyKey: string): Promise<InvoiceWriteOutcome>;
  update(id: string, payload: UpdateInvoicePayload): Promise<InvoiceWriteOutcome>;
  /**
   * The transitions and delete take the version the person acted on (`updatedAt`, for example the
   * one a confirm dialog was opened with). Left out, the cached invoice's version is sent.
   */
  remove(id: string, updatedAt?: string | null): Promise<InvoicingWriteResult>;
  issue(id: string, updatedAt?: string | null): Promise<InvoicingWriteResult>;
  /** With `addToSelfAssessment`, the backend adds it to Self Assessment in the same save. */
  markPaid(
    id: string,
    paidDate: string,
    updatedAt?: string | null,
    addToSelfAssessment?: boolean,
  ): Promise<InvoicingWriteResult>;
  /** Moves a paid invoice's date, and the date of the income it added to Self Assessment. */
  changePaidDate(
    id: string,
    paidDate: string,
    updatedAt?: string | null,
  ): Promise<InvoiceWriteOutcome>;
  /** Puts a paid invoice back to issued and removes the income it added to Self Assessment. */
  markUnpaid(id: string, updatedAt?: string | null): Promise<InvoiceWriteOutcome>;
  voidInvoice(id: string, updatedAt?: string | null): Promise<InvoicingWriteResult>;
  /** Puts an issued or void invoice back to draft. */
  restoreToDraft(id: string, updatedAt?: string | null): Promise<InvoiceWriteOutcome>;
  syncToTax(id: string, updatedAt?: string | null): Promise<InvoicingWriteResult>;
}

export interface InvoiceWriteOutcome {
  result: InvoicingWriteResult;
  /** The engine's line when the backend refused for a reason the person can act on; else null. */
  refusal: string | null;
}

const refusalLine = (error: unknown): string | null =>
  error instanceof BackendError && error.status === 409 ? shownInvoiceRefusal(error.detail) : null;

const pathOf = (id: string, action?: string) =>
  `/invoices/${encodeURIComponent(id)}${action ? `/${action}` : ""}`;

/** Which reads a saved invoice write changes, beyond the invoice list itself. */
type InvoiceRefresh = "invoices" | "billing" | "tax";

/**
 * Invoice mutations for S23 PR C. Every body is parsed by the contract's strict request schema
 * before sending. `POST /invoices` carries the caller's idempotency key; every other write carries
 * `If-Match` from the cached invoice's `updatedAt` and is never sent without it. After a save the
 * affected keys are read again: creating, voiding or deleting an invoice refreshes the invoices,
 * the work log entries and the settings (the next number); a sync refreshes the invoices and the
 * tax records. A conflict, a refusal (404 included) or an unknown outcome reads the three
 * invoicing lists again (and the tax records after a sync).
 */
export function useInvoiceWrites(): InvoiceWrites {
  const api = useApi();
  const queryClient = useQueryClient();

  const refresh = useCallback(
    (scope: InvoiceRefresh) => {
      const keys = [queryKeys.invoices()] as Array<ReadonlyArray<string>>;
      if (scope === "billing") {
        keys.push(queryKeys.workLogs(), queryKeys.invoicingSettings());
      } else if (scope === "tax") {
        keys.push(queryKeys.taxRecords());
      }
      return Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
        .then(() => undefined)
        .catch(() => undefined);
    },
    [queryClient],
  );

  const ifMatchOf = useCallback(
    (id: string) =>
      ifMatchFor(
        queryClient
          .getQueryData<Array<AppInvoice>>(queryKeys.invoices())
          ?.find((row) => row.id === id)?.updatedAt,
      ),
    [queryClient],
  );

  const handleWriteError = useCallback(
    async (error: unknown): Promise<InvoicingWriteResult> => {
      if (isConflict(error)) {
        await refresh("billing");
        return "conflict";
      }
      if (isRefusal(error)) {
        await refresh("billing");
        return "refused";
      }
      return "failed";
    },
    [refresh],
  );

  /** One conditional write: parsed, sent with If-Match (or held back and read again), refreshed. */
  const conditional = useCallback(
    async (
      id: string,
      path: string,
      method: "PATCH" | "POST" | "DELETE",
      parsed: { success: true; data: unknown } | { success: false } | null,
      scope: InvoiceRefresh,
      updatedAt?: string | null,
    ): Promise<InvoiceWriteOutcome> => {
      if (parsed !== null && !parsed.success) {
        return { result: "invalid", refusal: null };
      }
      const ifMatch = updatedAt === undefined ? ifMatchOf(id) : ifMatchFor(updatedAt);
      if (!ifMatch) {
        await refresh("billing");
        return { result: "refused", refusal: null };
      }
      try {
        if (method === "DELETE") {
          await need(api).request(path, {
            method,
            schema: DeleteInvoiceResponse.loose(),
            allowEmpty: true,
            ifMatch,
          });
        } else {
          await need(api).request(path, {
            method,
            ...(parsed !== null && { body: parsed.data }),
            schema: AppInvoiceEnvelope,
            ifMatch,
          });
        }
        await refresh(scope);
        return { result: "saved", refusal: null };
      } catch (error) {
        const result = await handleWriteError(error);
        if (result === "failed") {
          // A write that timed out may still have landed on the server.
          void refresh("billing");
        }
        if (scope === "tax") {
          // Refused too: a record changed or deleted elsewhere is read again before the next try.
          void refresh("tax");
        }
        return { result, refusal: refusalLine(error) };
      }
    },
    [api, handleWriteError, ifMatchOf, refresh],
  );

  const create = useCallback(
    async (payload: CreateInvoicePayload, idempotencyKey: string): Promise<InvoiceWriteOutcome> => {
      const parsed = CreateInvoiceRequest.safeParse(payload);
      if (!parsed.success) {
        return { result: "invalid", refusal: null };
      }
      try {
        await need(api).request("/invoices", {
          method: "POST",
          body: parsed.data,
          schema: AppInvoiceEnvelope,
          idempotencyKey,
        });
        await refresh("billing");
        return { result: "saved", refusal: null };
      } catch (error) {
        // A 409 here is either the key still running or entries already on an invoice; the
        // contract gives both the same code, so the outcome is unknown, never "nothing changed".
        // Only a refusal in the engine's own words is a definite answer.
        const refusal = refusalLine(error);
        const result = isBusyKey(error) && !refusal ? "failed" : await handleWriteError(error);
        if (result === "failed") {
          // A POST that timed out may still have landed on the server.
          void refresh("billing");
        }
        return { result, refusal };
      }
    },
    [api, handleWriteError, refresh],
  );

  const update = useCallback(
    (id: string, payload: UpdateInvoicePayload) =>
      conditional(id, pathOf(id), "PATCH", UpdateInvoiceRequest.safeParse(payload), "invoices"),
    [conditional],
  );
  const plain = useCallback(
    async (...args: Parameters<typeof conditional>) => (await conditional(...args)).result,
    [conditional],
  );
  // The server takes no If-Match on DELETE today; it is sent anyway so no write goes without it.
  const remove = useCallback(
    (id: string, updatedAt?: string | null) =>
      plain(id, pathOf(id), "DELETE", null, "billing", updatedAt),
    [plain],
  );
  const issue = useCallback(
    (id: string, updatedAt?: string | null) =>
      plain(
        id,
        pathOf(id, "issue"),
        "POST",
        IssueInvoiceRequest.safeParse({}),
        "invoices",
        updatedAt,
      ),
    [plain],
  );
  const markPaid = useCallback(
    (id: string, paidDate: string, updatedAt?: string | null, addToSelfAssessment?: boolean) =>
      plain(
        id,
        pathOf(id, "mark-paid"),
        "POST",
        MarkInvoicePaidRequest.safeParse({
          paidDate,
          ...(addToSelfAssessment !== undefined && { addToSelfAssessment }),
        }),
        // Added in the same save, the tax records are read again too.
        addToSelfAssessment ? "tax" : "invoices",
        updatedAt,
      ),
    [plain],
  );
  const voidInvoice = useCallback(
    (id: string, updatedAt?: string | null) =>
      plain(id, pathOf(id, "void"), "POST", VoidInvoiceRequest.safeParse({}), "billing", updatedAt),
    [plain],
  );
  const syncToTax = useCallback(
    (id: string, updatedAt?: string | null) =>
      plain(
        id,
        pathOf(id, "sync-to-tax"),
        "POST",
        SyncInvoiceToTaxRequest.safeParse({}),
        "tax",
        updatedAt,
      ),
    [plain],
  );

  const changePaidDate = useCallback(
    (id: string, paidDate: string, updatedAt?: string | null) =>
      conditional(
        id,
        pathOf(id, "change-paid-date"),
        "POST",
        ChangeInvoicePaidDateRequest.safeParse({ paidDate }),
        "tax",
        updatedAt,
      ),
    [conditional],
  );
  const markUnpaid = useCallback(
    (id: string, updatedAt?: string | null) =>
      conditional(
        id,
        pathOf(id, "mark-unpaid"),
        "POST",
        MarkInvoiceUnpaidRequest.safeParse({}),
        "tax",
        updatedAt,
      ),
    [conditional],
  );
  const restoreToDraft = useCallback(
    (id: string, updatedAt?: string | null) =>
      conditional(
        id,
        pathOf(id, "restore-draft"),
        "POST",
        RestoreInvoiceToDraftRequest.safeParse({}),
        // A void invoice takes its work entries back.
        "billing",
        updatedAt,
      ),
    [conditional],
  );

  return {
    create,
    update,
    remove,
    issue,
    markPaid,
    changePaidDate,
    markUnpaid,
    voidInvoice,
    restoreToDraft,
    syncToTax,
  };
}

// ---------------------------------------------------------------------------
// Invoicing settings write (PATCH)
// ---------------------------------------------------------------------------

export interface InvoicingSettingsWrites {
  save(payload: UpdateInvoicingSettingsPayload): Promise<InvoicingWriteResult>;
}

/**
 * The Invoicing settings save for S23 PR D: `PATCH /invoicing/settings`, the body parsed by the
 * contract's strict request schema first, with `If-Match` from the cached settings' `updatedAt`.
 * Settings that were saved before are never sent without it: a row with no readable version is
 * held back and read again. The one exception is settings never saved (the server answers its
 * defaults with no `id` and no `updatedAt`, and sends no ETag): there is no version to match, and
 * the backend creates the row on that first PATCH, as web sends it. After a save, a conflict or a
 * refusal the settings are read again (the next invoice number and the default rate follow them);
 * an unknown outcome reads them again in the background.
 */
export function useInvoicingSettingsWrites(): InvoicingSettingsWrites {
  const api = useApi();
  const queryClient = useQueryClient();

  const refreshSettings = useCallback(
    () =>
      queryClient
        .invalidateQueries({ queryKey: queryKeys.invoicingSettings() })
        .catch(() => undefined),
    [queryClient],
  );

  const save = useCallback(
    async (payload: UpdateInvoicingSettingsPayload): Promise<InvoicingWriteResult> => {
      const parsed = UpdateInvoicingSettingsRequest.safeParse(payload);
      if (!parsed.success) {
        return "invalid";
      }
      const cached = queryClient.getQueryData<AppInvoicingSettings>(queryKeys.invoicingSettings());
      const neverSaved = cached?.neverSaved === true;
      const ifMatch = ifMatchFor(cached?.updatedAt);
      if (!ifMatch && !neverSaved) {
        await refreshSettings();
        return "refused";
      }
      try {
        await need(api).request("/invoicing/settings", {
          method: "PATCH",
          body: parsed.data,
          schema: AppInvoicingSettingsEnvelope,
          ...(ifMatch && { ifMatch }),
        });
        await refreshSettings();
        return "saved";
      } catch (error) {
        if (isConflict(error)) {
          await refreshSettings();
          return "conflict";
        }
        if (isRefusal(error)) {
          await refreshSettings();
          return "refused";
        }
        // A save that timed out may still have landed on the server.
        void refreshSettings();
        return "failed";
      }
    },
    [api, queryClient, refreshSettings],
  );

  return { save };
}

/**
 * The tax records behind Self Assessment (E12 S13, plan 9.10d): `GET /tax-records`, the same `/v1`
 * route web's loader reads, and the three writes web's tax action sends.
 *
 * The read follows `X-Next-Cursor` to the last page, as web's `backendFetchAll`: a page that fails
 * fails the whole read, so the screen shows its error and never a smaller bill worked out from part
 * of the list. Rows are a loose pick of the contract's `TaxRecordDto` (older and newer backends, as
 * S5's account reads): unknown fields ignored, and only what the engine reads a record by required.
 *
 * Writes: `POST` with an idempotency key, `PATCH /tax-records/:id` with `If-Match` and `DELETE`.
 * Each body is parsed by the contract's strict request schema before it is sent, and the body
 * builder never names `accountId` or any receipt field: an account link is changed on the website
 * only (decision 6), and on a `PATCH` a null `accountId` would clear it. Each answer updates the
 * one cached list; a 412 reads the list again.
 */
import { BackendError, MAX_PAGES } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  CreateTaxRecordRequest,
  DeleteTaxRecordResponse,
  etagFor,
  TaxRecordDto,
  UpdateTaxRecordRequest,
} from "@flump/api-contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

/**
 * A tax record as the app reads it: what the engine needs to place and count it is required; the
 * end date, notes, link, receipt flag and version may be absent. Unknown fields are ignored.
 */
const AppTaxRecordFields = TaxRecordDto.pick({
  id: true,
  type: true,
  source: true,
  category: true,
  name: true,
  amount: true,
  frequency: true,
  date: true,
  endDate: true,
  notes: true,
  accountId: true,
  hasReceipt: true,
  // The record's version, sent back as `If-Match` on an edit.
  updatedAt: true,
})
  .partial()
  .required({
    id: true,
    type: true,
    source: true,
    category: true,
    name: true,
    amount: true,
    frequency: true,
    date: true,
  });
const AppTaxRecordRow = AppTaxRecordFields.loose();
const AppTaxRecordPage = AppTaxRecordRow.array();
// Typed from the known fields: the loose schema's index signature would hide them under `Omit`.
type AppTaxRecordRow = ReturnType<typeof AppTaxRecordFields.parse>;

/** One saved record as the app holds it, in the engine's shape (a missing date or note is null). */
export type AppTaxRecord = Omit<AppTaxRecordRow, "endDate" | "notes"> & {
  endDate: string | null;
  notes: string | null;
};

const asRecord = (row: AppTaxRecordRow): AppTaxRecord => ({
  ...row,
  endDate: row.endDate ?? null,
  notes: row.notes ?? null,
});

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/**
 * Every page of `GET /tax-records`, following `X-Next-Cursor`. A failed page throws (a partial list
 * is an error, never a smaller list), and so does a server that never stops paging.
 */
async function fetchAllTaxRecords(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<AppTaxRecord>> {
  const rows: Array<AppTaxRecord> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result: { data: Array<AppTaxRecordRow>; nextCursor: string | null } = await need(
      api,
    ).requestPage("/tax-records", {
      schema: AppTaxRecordPage,
      signal,
      ...(cursor && { query: { cursor } }),
    });
    rows.push(...result.data.map(asRecord));
    cursor = result.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  throw new BackendError("bad-response", "/tax-records");
}

export interface TaxRecordsQuery {
  data?: Array<AppTaxRecord>;
  error: unknown;
  isFetching: boolean;
  refetch(): void;
}

/**
 * The saved records, cached under their one key. Never sealed for offline reading (decision 5):
 * `enabled: false` (offline) sends nothing.
 */
export function useTaxRecordsQuery({
  enabled = true,
}: { enabled?: boolean } = {}): TaxRecordsQuery {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.taxRecords(),
    queryFn: ({ signal }) => fetchAllTaxRecords(api, signal),
    enabled,
  });
}

/** What the record form gives: web's dialog fields, less the link and the receipt. */
export interface TaxRecordValues {
  name: string;
  source: AppTaxRecord["source"];
  type: AppTaxRecord["type"];
  category: string;
  amount: number;
  date: string;
  frequency: AppTaxRecord["frequency"];
  /** "" for none. A one-off has none. */
  endDate: string;
  /** "" for none. */
  notes: string;
}

/**
 * The body for a create or an update, as web's action builds it: an empty end date or note is
 * null, and a one-off carries no end date (the form hides it). Never `accountId`, never a receipt
 * field: a link stays as it is, and receipts are added on the website.
 */
function taxRecordBody(values: TaxRecordValues) {
  return {
    name: values.name,
    source: values.source,
    type: values.type,
    category: values.category,
    amount: values.amount,
    date: values.date,
    frequency: values.frequency,
    endDate: values.frequency === "one-off" || values.endDate === "" ? null : values.endDate,
    notes: values.notes === "" ? null : values.notes,
  };
}

/** Web's `versionEtag`: the `If-Match` for a version, or none when it is missing or not a date. */
function ifMatchFor(updatedAt: string | null | undefined): string | undefined {
  if (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt))) {
    return undefined;
  }
  return etagFor(updatedAt);
}

/**
 * `POST /tax-records`. Throws before sending a body the contract refuses, or a BackendError. The
 * caller names the Idempotency-Key (one per add, the same on its retries).
 */
async function createTaxRecord(
  api: ApiClient | null,
  values: TaxRecordValues,
  idempotencyKey: string,
): Promise<AppTaxRecord> {
  const body = CreateTaxRecordRequest.parse(taxRecordBody(values));
  const saved = await need(api).request("/tax-records", {
    method: "POST",
    body,
    schema: AppTaxRecordRow,
    idempotencyKey,
  });
  return asRecord(saved);
}

/** `PATCH /tax-records/:id` with the version last read as `If-Match`. */
async function updateTaxRecord(
  api: ApiClient | null,
  id: string,
  values: TaxRecordValues,
  updatedAt: string | null | undefined,
): Promise<AppTaxRecord> {
  const body = UpdateTaxRecordRequest.parse(taxRecordBody(values));
  const ifMatch = ifMatchFor(updatedAt);
  const saved = await need(api).request(`/tax-records/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
    schema: AppTaxRecordRow,
    ...(ifMatch && { ifMatch }),
  });
  return asRecord(saved);
}

/** `DELETE /tax-records/:id`. An empty answer is a delete too. */
async function deleteTaxRecord(api: ApiClient | null, id: string): Promise<void> {
  await need(api).request(`/tax-records/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: DeleteTaxRecordResponse.loose(),
    allowEmpty: true,
  });
}

/**
 * How a write ended: saved (the answer is in the cached list), conflict (the record changed
 * somewhere else: nothing saved, the list read again, 412) or failed (nothing changed).
 */
export type TaxRecordWriteResult = "saved" | "conflict" | "failed";

const key = queryKeys.taxRecords();

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

export interface TaxRecordWrites {
  /** `idempotencyKey`: one per add the person makes, the same on its retries. */
  add(values: TaxRecordValues, idempotencyKey: string): Promise<TaxRecordWriteResult>;
  update(id: string, values: TaxRecordValues): Promise<TaxRecordWriteResult>;
  remove(id: string): Promise<TaxRecordWriteResult>;
}

/**
 * The three record writes. Each answer is written into the one cached list, so the bill, the
 * strip and the source page follow at once. A 412 reads the list again, so the open form starts
 * again from the fresh record and the next try sends its version.
 */
export function useTaxRecordWrites(): TaxRecordWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const setRows = useCallback(
    (change: (rows: Array<AppTaxRecord>) => Array<AppTaxRecord>) =>
      writeAnswer<Array<AppTaxRecord>>(queryClient, key, (rows) => change(rows ?? [])),
    [queryClient],
  );
  const add = useCallback(
    async (values: TaxRecordValues, idempotencyKey: string): Promise<TaxRecordWriteResult> => {
      try {
        const created = await createTaxRecord(api, values, idempotencyKey);
        // A retry of an add that landed answers with the same record: it replaces, never doubles.
        await setRows((rows) => [...rows.filter((row) => row.id !== created.id), created]);
        return "saved";
      } catch {
        // A POST that timed out or lost its answer may still have landed: read the list again so
        // the record shows if it did. Not awaited, so the sheet says the add failed at once.
        void queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return "failed";
      }
    },
    [api, queryClient, setRows],
  );
  const update = useCallback(
    async (id: string, values: TaxRecordValues): Promise<TaxRecordWriteResult> => {
      const current = queryClient
        .getQueryData<Array<AppTaxRecord>>(key)
        ?.find((row) => row.id === id);
      try {
        const saved = await updateTaxRecord(api, id, values, current?.updatedAt);
        await setRows((rows) => rows.map((row) => (row.id === id ? saved : row)));
        return "saved";
      } catch (error) {
        if (!isConflict(error)) {
          return "failed";
        }
        await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return "conflict";
      }
    },
    [api, queryClient, setRows],
  );
  const remove = useCallback(
    async (id: string): Promise<TaxRecordWriteResult> => {
      try {
        await deleteTaxRecord(api, id);
      } catch {
        // The record stays: the server still has it.
        return "failed";
      }
      await setRows((rows) => rows.filter((row) => row.id !== id));
      // A record made from an invoice clears that invoice's link on the server; reading the
      // invoices again brings "Add to Self Assessment" back on its card.
      void queryClient.invalidateQueries({ queryKey: queryKeys.invoices() }).catch(() => undefined);
      return "saved";
    },
    [api, queryClient, setRows],
  );
  return { add, update, remove };
}

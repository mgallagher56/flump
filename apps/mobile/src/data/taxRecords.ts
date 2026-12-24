/**
 * The tax records behind Self Assessment (E12 S13, plan 9.10d): `GET /tax-records`, the same `/v1`
 * route web's loader reads, and the three writes web's tax action sends.
 *
 * The read follows `X-Next-Cursor` to the last page, as web's `backendFetchAll`: a page that fails
 * fails the whole read, so the screen shows its error and never a smaller bill worked out from part
 * of the list. Rows are a loose pick of the contract's `TaxRecordDto` (older and newer backends, as
 * S5's account reads): unknown fields ignored, and only what the engine reads a record by required.
 *
 * Writes: `POST` with an idempotency key, `PATCH /tax-records/:id` with `If-Match`, `DELETE` and bulk-delete,
 * and `POST /tax-records/bulk` for a year's copies. Each body is parsed by the contract's strict
 * request schema before it is sent. The linked account is always named: an id links it and null
 * clears it. Each answer updates the one cached list; a 412 reads the list again.
 *
 * Receipts, as web's tax action: after the record saves, a new file goes as raw bytes to
 * `PUT /tax-records/:id/receipt` (`uploadReceipt`), and a removed one is `receiptData: null` in the
 * record's own `PATCH` (web's `receiptClear`). A failed upload leaves the record saved, and the
 * screen says why in web's `receiptUploadError` words; a Flump Plus refusal is web's Plus note.
 */
import { BackendError, MAX_PAGES } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  BulkCreateTaxRecordsRequest,
  BulkDeleteTaxRecordsRequest,
  BulkDeleteTaxRecordsResponse,
  CreateTaxRecordRequest,
  DeleteTaxRecordResponse,
  MAX_BULK_TAX_RECORDS,
  TaxRecordDto,
  UpdateTaxRecordRequest,
} from "@flump/api-contract";
import { bulkTaxRecordRequests } from "@flump/finance-engine/self-assessment";
import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useCallback } from "react";
import { useApi, useReceiptDevice } from "./ApiProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";
import { taxReceiptPath } from "./receiptFiles";
import type { ReadyReceipt } from "./receiptFiles";
import { uploadReceiptTo } from "./receiptUpload";
import type { ReceiptUploadProblem } from "./receiptUpload";
import {
  beforeEdits,
  endOf,
  explainNewRecords,
  idsKnown,
  isTypedAdd,
  keyFor,
  landedTypedAdd,
  figureOf,
  leftToCopy,
  samePersonSignedIn,
  triedAs,
  unansweredOf,
  valuesOf,
} from "./unansweredTaxWrites";
import type { CopyYearChoice, UnansweredCopy } from "./unansweredTaxWrites";
import { writeAnswer } from "./writeAnswer";

/**
 * A tax record as the app reads it: what the engine needs to place and count it is required; the
 * end date, notes, link, receipt flag, receipt name and type, and version may be absent. Unknown
 * fields are ignored.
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
  receiptFilename: true,
  receiptMimeType: true,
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
  /** A read has finished, with records or with an error. */
  isFetched: boolean;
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

/**
 * Reads the records again, for a screen's pull to refresh. Only a query in use and switched on is
 * read, so offline it sends nothing.
 */
export function useRefreshTaxRecords(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.refetchQueries({ queryKey: queryKeys.taxRecords(), type: "active" }),
    [queryClient],
  );
}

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
  accountId: string | null;
}

/**
 * The body for a create or an update, as web's action builds it: an empty end date or note is
 * null, and a one-off carries no end date (the form hides it). Never a receipt file: that goes to
 * its own route after the record saves.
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
    accountId: values.accountId,
  };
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
  saved: AppTaxRecord | undefined,
  clearReceipt: boolean,
): Promise<AppTaxRecord> {
  // Leaving receiptData out keeps the stored receipt (E20-N15); null removes it, as web's
  // `receiptClear`.
  const { accountId, ...fields } = taxRecordBody(values);
  const body = UpdateTaxRecordRequest.parse({
    ...fields,
    ...(accountId !== (saved?.accountId ?? null) && { accountId }),
    ...(clearReceipt && { receiptData: null }),
  });
  const ifMatch = ifMatchFor(saved?.updatedAt);
  const answer = await need(api).request(`/tax-records/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
    schema: AppTaxRecordRow,
    ...(ifMatch && { ifMatch }),
  });
  return asRecord(answer);
}

/** `DELETE /tax-records/:id`. An empty answer is a delete too. */
async function deleteTaxRecord(api: ApiClient | null, id: string): Promise<void> {
  await need(api).request(`/tax-records/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: DeleteTaxRecordResponse.loose(),
    allowEmpty: true,
  });
}

async function bulkCreateTaxRecords(
  api: ApiClient | null,
  body: unknown,
  idempotencyKey: string,
): Promise<Array<string>> {
  const made = await need(api).request("/tax-records/bulk", {
    method: "POST",
    body: BulkCreateTaxRecordsRequest.parse(body),
    schema: AppTaxRecordPage,
    idempotencyKey,
  });
  return made.map((row) => row.id);
}

async function bulkDeleteTaxRecords(api: ApiClient | null, body: unknown): Promise<void> {
  await need(api).request("/tax-records/bulk-delete", {
    method: "POST",
    body: BulkDeleteTaxRecordsRequest.parse(body),
    schema: BulkDeleteTaxRecordsResponse.loose(),
  });
}

/**
 * How a write ended: saved (the answer is in the cached list), conflict (the record changed
 * somewhere else: nothing saved, the list read again, 412) or failed (nothing changed).
 */
type TaxRecordWriteResult = "saved" | "conflict" | "failed";

/** How a receipt upload ended, for a record that saved. */
export type ReceiptUploadResult = { kind: "saved" } | ReceiptUploadProblem;

/** A record write's result, and the saved record's id when it saved (for its receipt). */
export interface TaxRecordSaved {
  result: TaxRecordWriteResult;
  id?: string;
  alreadyAdded?: boolean;
}

interface TaxRecordsWritten {
  result: "saved" | "failed";
  done: number;
}

interface TaxYearCopied extends Omit<TaxRecordsWritten, "result"> {
  result: TaxRecordsWritten["result"] | "already-copied";
}

const key = queryKeys.taxRecords();

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

class SignedOutError extends Error {}
class ListNotReadError extends Error {}

type Rows = ReadonlyArray<AppTaxRecord>;

export interface TaxRecordWrites {
  /** `form`: the open form's own id, so its retries are one add. Left out, the account, category and date say which add it is. */
  add(values: TaxRecordValues, form?: string): Promise<TaxRecordSaved>;
  /** `clearReceipt`: removes the stored receipt in the same write (web's `receiptClear`). */
  update(
    id: string,
    values: TaxRecordValues,
    options?: { clearReceipt?: boolean },
  ): Promise<TaxRecordSaved>;
  remove(id: string): Promise<TaxRecordWriteResult>;
  copyYear(request: CopyTaxYearRequest, choice: CopyYearChoice): Promise<TaxYearCopied>;
  removeAll(ids: ReadonlyArray<string>): Promise<TaxRecordsWritten>;
  /** Sends a new receipt for a saved record, replacing any it had, then removes the file. */
  uploadReceipt(id: string, file: ReadyReceipt): Promise<ReceiptUploadResult>;
}

/**
 * The record writes. Each answer is written into the one cached list, so the bill, the
 * strip and the source page follow at once. A 412 reads the list again, so the open form starts
 * again from the fresh record and the next try sends its version.
 */
export function useTaxRecordWrites(): TaxRecordWrites {
  const api = useApi();
  const receipts = useReceiptDevice();
  const queryClient = useQueryClient();
  const setRows = useCallback(
    async (
      stillSignedIn: () => boolean,
      change: (rows: Array<AppTaxRecord>) => Array<AppTaxRecord>,
    ) => {
      if (stillSignedIn()) {
        await writeAnswer<Array<AppTaxRecord>>(queryClient, key, (rows) => change(rows ?? []));
      }
    },
    [queryClient],
  );
  const readAgain = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
    return queryClient.getQueryState(key)?.isInvalidated === false
      ? (queryClient.getQueryData<Array<AppTaxRecord>>(key) ?? null)
      : null;
  }, [queryClient]);
  const readAgainOrFail = useCallback(async () => {
    const rows = await readAgain();
    if (!rows) {
      throw new ListNotReadError();
    }
    return rows;
  }, [readAgain]);
  const update = useCallback(
    async (
      id: string,
      values: TaxRecordValues,
      options?: { clearReceipt?: boolean },
    ): Promise<TaxRecordSaved> => {
      const stillSignedIn = samePersonSignedIn(queryClient);
      const unanswered = unansweredOf(queryClient);
      const current = queryClient
        .getQueryData<Array<AppTaxRecord>>(key)
        ?.find((row) => row.id === id);
      try {
        if (current && !unanswered.beforeEdits.has(id)) {
          unanswered.beforeEdits.set(id, current);
        }
        const saved = await updateTaxRecord(
          api,
          id,
          values,
          current,
          options?.clearReceipt ?? false,
        );
        await setRows(stillSignedIn, (rows) => rows.map((row) => (row.id === id ? saved : row)));
        return { result: "saved", id };
      } catch (error) {
        if (!isConflict(error)) {
          return { result: "failed" };
        }
        await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return { result: "conflict" };
      }
    },
    [api, queryClient, setRows],
  );
  const createOnce = useCallback(
    async (
      values: TaxRecordValues,
      { addKey, sentBefore }: { addKey: string; sentBefore: boolean },
      stillSignedIn: () => boolean,
      onNewKey: (newKey: string) => void,
    ): Promise<AppTaxRecord> => {
      if (!stillSignedIn()) {
        throw new SignedOutError();
      }
      const created = await createTaxRecord(api, values, addKey);
      if (!sentBefore || (await readAgainOrFail()).some((row) => row.id === created.id)) {
        return created;
      }
      const newKey = Crypto.randomUUID();
      onNewKey(newKey);
      if (!stillSignedIn()) {
        throw new SignedOutError();
      }
      return createTaxRecord(api, values, newKey);
    },
    [api, readAgainOrFail],
  );
  const addTyped = useCallback(
    async (values: TaxRecordValues, form: string): Promise<TaxRecordSaved> => {
      const stillSignedIn = samePersonSignedIn(queryClient);
      const unanswered = unansweredOf(queryClient);
      const held = unanswered.typed.get(form) ?? {
        idsBefore: idsKnown(unanswered, queryClient.getQueryData<Rows>(key) ?? []),
        tried: new Set<string>(),
        keys: new Map<string, string>(),
      };
      const body = JSON.stringify(values);
      const addKey = held.keys.get(body) ?? (held.keys.size === 0 ? form : Crypto.randomUUID());
      const sentBefore = held.keys.has(body);
      const changed = [...held.keys.keys()].some((tried) => tried !== body);
      unanswered.typed.set(form, held);
      try {
        const landed = changed
          ? landedTypedAdd(held, beforeEdits(unanswered, await readAgainOrFail()))
          : undefined;
        held.keys.set(body, addKey);
        held.tried.add(triedAs(values));
        if (landed) {
          if (!stillSignedIn()) {
            throw new SignedOutError();
          }
          const updated = await update(landed.id, values);
          if (updated.result === "saved") {
            unanswered.typed.delete(form);
            explainNewRecords(unanswered, [landed.id]);
          }
          return updated;
        }
        const created = await createOnce(values, { addKey, sentBefore }, stillSignedIn, (newKey) =>
          held.keys.set(body, newKey),
        );
        unanswered.typed.delete(form);
        explainNewRecords(unanswered, [created.id]);
        // A retry of an add that landed answers with the same record: it replaces, never doubles.
        await setRows(stillSignedIn, (rows) => [
          ...rows.filter((row) => row.id !== created.id),
          created,
        ]);
        return { result: "saved", id: created.id };
      } catch {
        // A POST that timed out or lost its answer may still have landed: read the list again so
        // the record shows if it did. Not awaited, so the sheet says the add failed at once.
        void queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return { result: "failed" };
      }
    },
    [createOnce, queryClient, readAgainOrFail, setRows, update],
  );
  const add = useCallback(
    async (values: TaxRecordValues, form?: string): Promise<TaxRecordSaved> => {
      if (form !== undefined) {
        return addTyped(values, form);
      }
      const stillSignedIn = samePersonSignedIn(queryClient);
      const unanswered = unansweredOf(queryClient);
      const { adds } = unanswered;
      const figure = figureOf(values);
      const held = adds.get(figure);
      try {
        if (held) {
          const rows = await readAgainOrFail();
          const landed = beforeEdits(unanswered, rows).find(
            (row) =>
              !held.idsBefore.has(row.id) &&
              (held.tried.has(triedAs(row)) || !isTypedAdd(unanswered, row)) &&
              (figureOf(row) === figure || !adds.has(figureOf(row))) &&
              (row.accountId === values.accountId ||
                (row.name === values.name && !unanswered.copied.has(valuesOf(row)))),
          );
          if (landed) {
            adds.delete(figure);
            if (landed.accountId === values.accountId) {
              explainNewRecords(unanswered, [landed.id]);
            }
            const now = rows.find((row) => row.id === landed.id) ?? landed;
            return figureOf(now) === figure && Number(now.amount) === values.amount
              ? { result: "saved", id: landed.id }
              : { result: "failed", alreadyAdded: true };
          }
        }
        const body = JSON.stringify(values);
        const sentBefore = held?.body === body;
        const addKey = sentBefore ? held.key : Crypto.randomUUID();
        const idsBefore =
          held?.idsBefore ?? idsKnown(unanswered, queryClient.getQueryData<Rows>(key) ?? []);
        const tried = new Set([...(held?.tried ?? []), triedAs(values)]);
        adds.set(figure, { idsBefore, tried, body, key: addKey });
        const created = await createOnce(values, { addKey, sentBefore }, stillSignedIn, (newKey) =>
          adds.set(figure, { idsBefore, tried, body, key: newKey }),
        );
        adds.delete(figure);
        explainNewRecords(unanswered, [created.id]);
        // A retry of an add that landed answers with the same record: it replaces, never doubles.
        await setRows(stillSignedIn, (rows) => [
          ...rows.filter((row) => row.id !== created.id),
          created,
        ]);
        return { result: "saved", id: created.id };
      } catch {
        // A POST that timed out or lost its answer may still have landed: read the list again so
        // the record shows if it did. Not awaited, so the sheet says the add failed at once.
        void queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return { result: "failed" };
      }
    },
    [addTyped, createOnce, queryClient, readAgainOrFail, setRows],
  );
  const remove = useCallback(
    async (id: string): Promise<TaxRecordWriteResult> => {
      const stillSignedIn = samePersonSignedIn(queryClient);
      try {
        await deleteTaxRecord(api, id);
      } catch {
        void queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return "failed";
      }
      await setRows(stillSignedIn, (rows) => rows.filter((row) => row.id !== id));
      // A record made from an invoice clears that invoice's link on the server; reading the
      // invoices again brings "Add to Self Assessment" back on its card.
      void queryClient.invalidateQueries({ queryKey: queryKeys.invoices() }).catch(() => undefined);
      return "saved";
    },
    [api, queryClient, setRows],
  );
  const copyYear = useCallback(
    async (request: CopyTaxYearRequest, choice: CopyYearChoice): Promise<TaxYearCopied> => {
      const stillSignedIn = samePersonSignedIn(queryClient);
      const unanswered = unansweredOf(queryClient);
      const before = unanswered.copy;
      const copy: UnansweredCopy = before ?? {
        idsBefore: idsKnown(unanswered, queryClient.getQueryData<Rows>(key) ?? []),
        from: choice.from,
        endsSent: [],
        keys: new Map<string, string>(),
      };
      unanswered.copy = copy;
      const total = request.records.length;
      let done = 0;
      const made: Array<string> = [];
      const send = async (body: CopyTaxYearRequest): Promise<boolean> => {
        let sentAny = false;
        if (body.records.length === 0 && body.capPreviousRecordIds.length === 0) {
          return sentAny;
        }
        for (const record of body.records) {
          unanswered.copied.add(valuesOf(record));
        }
        copy.endsSent = [...copy.endsSent, ...body.capPreviousRecordIds];
        for (const part of bulkTaxRecordRequests(body, MAX_BULK_TAX_RECORDS)) {
          if (!stillSignedIn()) {
            throw new SignedOutError();
          }
          const { key: partKey, sentBefore } = keyFor(copy.keys, part);
          sentAny ||= sentBefore;
          for (const id of await bulkCreateTaxRecords(api, part, partKey)) {
            unanswered.answered.add(id);
            made.push(id);
          }
          done += sentBefore ? 0 : part.records.length;
        }
        return sentAny;
      };
      let result: TaxYearCopied["result"] = "saved";
      try {
        let toSend = request;
        if (before) {
          const { left, unsure, landedIds } = leftToCopy(
            copy,
            unanswered,
            request,
            choice,
            await readAgainOrFail(),
          );
          if (unsure) {
            unanswered.copy = null;
            explainNewRecords(unanswered, landedIds);
            return { result: "already-copied", done };
          }
          toSend = left;
          copy.from = choice.from;
          done = total - left.records.length;
        }
        if (await send(toSend)) {
          const { left } = leftToCopy(copy, unanswered, request, choice, await readAgainOrFail());
          copy.keys.clear();
          done = total - left.records.length;
          await send(left);
        }
      } catch {
        result = "failed";
      }
      const now = await readAgain();
      if (result === "failed" && now) {
        const { left, unsure } = leftToCopy(copy, unanswered, request, choice, now);
        done = total - left.records.length;
        if (!unsure && done === total && left.capPreviousRecordIds.length === 0) {
          result = "saved";
        }
      }
      if (result === "saved") {
        unanswered.copy = null;
        explainNewRecords(unanswered, made);
        for (const end of copy.endsSent) {
          unanswered.endsDone.add(endOf(end));
        }
        if (now) {
          explainNewRecords(
            unanswered,
            leftToCopy(copy, unanswered, request, choice, now).landedIds,
          );
        }
      }
      return { result, done };
    },
    [api, queryClient, readAgain, readAgainOrFail],
  );
  const removeAll = useCallback(
    async (ids: ReadonlyArray<string>): Promise<TaxRecordsWritten> => {
      const stillSignedIn = samePersonSignedIn(queryClient);
      const gone = new Set<string>();
      try {
        for (let from = 0; from < ids.length; from += MAX_BULK_TAX_RECORDS) {
          if (!stillSignedIn()) {
            throw new SignedOutError();
          }
          const part = ids.slice(from, from + MAX_BULK_TAX_RECORDS);
          await bulkDeleteTaxRecords(api, { ids: part });
          for (const id of part) {
            gone.add(id);
          }
        }
      } catch {
        const rows = await readAgain();
        if (rows) {
          const left = new Set(rows.map((row) => row.id));
          for (const id of ids) {
            if (!left.has(id)) {
              gone.add(id);
            }
          }
        }
      }
      if (gone.size > 0) {
        await setRows(stillSignedIn, (rows) => rows.filter((row) => !gone.has(row.id)));
        void queryClient
          .invalidateQueries({ queryKey: queryKeys.invoices() })
          .catch(() => undefined);
      }
      return { result: gone.size === ids.length ? "saved" : "failed", done: gone.size };
    },
    [api, queryClient, readAgain, setRows],
  );
  const uploadReceipt = useCallback(
    async (id: string, file: ReadyReceipt): Promise<ReceiptUploadResult> => {
      const stillSignedIn = samePersonSignedIn(queryClient);
      // The version the record's own write just put in the cache.
      const current = queryClient
        .getQueryData<Array<AppTaxRecord>>(key)
        ?.find((row) => row.id === id);
      const result = await uploadReceiptTo(receipts, {
        path: taxReceiptPath(id),
        file,
        version: current?.updatedAt,
        schema: AppTaxRecordRow,
      });
      if (result.kind !== "saved") {
        return result;
      }
      const saved = asRecord(result.answer);
      await setRows(stillSignedIn, (rows) => rows.map((row) => (row.id === id ? saved : row)));
      return { kind: "saved" };
    },
    [queryClient, receipts, setRows],
  );
  return { add, update, remove, copyYear, removeAll, uploadReceipt };
}

/**
 * The fixture server's work log and invoicing (E12 S23 PR D), as the backend's
 * `invoicing.service.ts` answers them closely enough for `invoicing.yaml`: the settings, the work
 * log and the invoices with their transitions, each body parsed with the contract's strict
 * schema first, `If-Match` checked when sent (a missing row is 404 before a stale one is 412), the
 * state rules as 409, and the figures from the engine. Lists come a page at a time with
 * `{ entries | invoices, nextCursor }` and `X-Next-Cursor`. Creates honour `Idempotency-Key` as the
 * backend's interceptor: the same key and body replay the first answer, another body is 422.
 * Pure functions over a store; the server keeps one store per household until a reset.
 */
import { randomUUID } from "node:crypto";
import {
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  etagFor,
  InvoiceDto,
  InvoiceLineDto,
  InvoicingSettingsDto,
  IssueInvoiceRequest,
  MarkInvoicePaidRequest,
  MarkInvoiceUnpaidRequest,
  SyncInvoiceToTaxRequest,
  TaxRecordDto,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  VoidInvoiceRequest,
  WorkLogEntryDto,
} from "@flump/api-contract";
import {
  calculateInvoiceTotals,
  calculateWorkLogAmount,
  checkPaidDate,
  getUkTaxYearForDate,
  INVOICE_REFUSALS,
  isInvoiceNumberTaken,
  nextInvoiceNumberInSequence,
} from "@flump/finance-engine/invoicing";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";

/** Rows per page: small, so a list of two takes two pages and the app reads past the first. */
const INVOICING_PAGE_SIZE = 1;

/** The backend's defaults for settings never saved. */
const DEFAULT_PREFIX = "INV-";
const DEFAULT_SEQUENCE = 1;
const DEFAULT_TERMS_DAYS = 30;

/** An invoice as stored: the figures are kept for a void invoice, whose entries are unlinked. */
type StoredInvoice = Omit<InvoiceDto, "entries" | "lineCount" | "totalHours" | "taxYear">;

interface IdempotentAnswer {
  body: string;
  status: 200 | 201;
  response: unknown;
  /** The first answer's ETag, sent again with a replay. */
  etag?: string;
}

export interface InvoicingStore {
  settings: InvoicingSettingsDto;
  workLogs: Array<WorkLogEntryDto>;
  invoices: Array<StoredInvoice>;
  /** `route key` to the first answer, kept until a reset. */
  idempotency: Map<string, IdempotentAnswer>;
}

/** What a household's settings hold when it has saved them; none means never saved. */
export type InvoicingSettingsSeed = Pick<
  InvoicingSettingsDto,
  | "defaultHourlyRate"
  | "businessName"
  | "businessAddress"
  | "businessEmail"
  | "vatNumber"
  | "invoicePrefix"
  | "nextInvoiceSequence"
  | "defaultPaymentTermsDays"
>;

export function seedInvoicingStore(at: Date, settings?: InvoicingSettingsSeed): InvoicingStore {
  const iso = at.toISOString();
  return {
    settings: InvoicingSettingsDto.parse(
      settings
        ? { ...settings, id: randomUUID(), createdAt: iso, updatedAt: iso }
        : {
            id: null,
            defaultHourlyRate: null,
            businessName: null,
            businessAddress: null,
            businessEmail: null,
            vatNumber: null,
            invoicePrefix: DEFAULT_PREFIX,
            nextInvoiceSequence: DEFAULT_SEQUENCE,
            defaultPaymentTermsDays: DEFAULT_TERMS_DAYS,
            createdAt: null,
            updatedAt: null,
          },
    ),
    workLogs: [],
    invoices: [],
    idempotency: new Map(),
  };
}

type Issues = Array<{ path: string; code: string; message: string }>;

export type InvoicingResult =
  | {
      status: 200 | 201;
      store: InvoicingStore;
      body: unknown;
      etag?: string;
      replayed?: true;
      /** A sync's new Self Assessment record, for the server to keep with the tax records. */
      taxRecord?: TaxRecordDto;
      /** A changed payment's Self Assessment record: its new date, or null to delete it. */
      movedTaxRecord?: { id: string; date: string | null };
    }
  | { status: 400; issues: Issues; message?: string }
  | { status: 404 }
  | { status: 409; message: string }
  | { status: 412 }
  | { status: 422 };

/** A write the backend would refuse, with the status it answers. */
export type RefusedResult = Exclude<InvoicingResult, { status: 200 | 201 }>;

export const isRefused = (result: InvoicingResult): result is RefusedResult =>
  result.status !== 200 && result.status !== 201;

const issuesOf = (error: {
  issues: ReadonlyArray<{ path: Array<PropertyKey>; code: string; message: string }>;
}): Issues =>
  error.issues.map((i) => ({
    path: ["body", ...i.path.map(String)].join("."),
    code: i.code,
    message: i.message,
  }));

/** A new version, always later than the last, as the backend's `updatedAt`. */
const nextVersion = (at: Date, last: string | null) =>
  new Date(Math.max(at.getTime(), last ? Date.parse(last) + 1 : 0)).toISOString();

/** An `If-Match` as the backend reads it: blank is the same as none. */
const sentIfMatch = (ifMatch: string | undefined) =>
  ifMatch !== undefined && ifMatch.trim() !== "" ? ifMatch : undefined;

const stale = (ifMatch: string | undefined, updatedAt: string | null) => {
  const sent = sentIfMatch(ifMatch);
  return sent !== undefined && sent !== etagFor(updatedAt ?? "");
};

const trimmedOrNull = (value: string | null | undefined) => value?.trim() || null;

function addDays(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** The linked entries in the backend's order: by date, then id. */
function entriesOf(store: InvoicingStore, invoiceId: string): Array<WorkLogEntryDto> {
  return store.workLogs
    .filter((e) => e.invoiceId === invoiceId)
    .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
}

/** An invoice as the backend answers it (`toInvoiceDto`). */
function invoiceDto(store: InvoicingStore, row: StoredInvoice): InvoiceDto {
  const entries = entriesOf(store, row.id);
  const lines = row.voidedLines ?? entries;
  const totals = calculateInvoiceTotals(
    lines.map((e) => ({ hoursWorked: e.hoursWorked, amount: e.amount })),
    row.vatRatePct,
  );
  // A void invoice's entries are unlinked, so it keeps its stored figures.
  const stored = entries.length === 0;
  return InvoiceDto.parse({
    ...row,
    taxYear: getUkTaxYearForDate(row.paidDate ?? row.issueDate),
    lineCount: lines.length,
    totalHours: totals.totalHours,
    subtotal: stored ? row.subtotal : totals.subtotal,
    vatAmount: stored ? row.vatAmount : totals.vatAmount,
    total: stored ? row.total : totals.total,
    entries,
  });
}

function page<T>(rows: ReadonlyArray<T>, cursor: string | null) {
  const start = cursor === null ? 0 : Number(cursor);
  if (!Number.isInteger(start) || start < 0 || start > rows.length) {
    return null;
  }
  const end = start + INVOICING_PAGE_SIZE;
  return { rows: rows.slice(start, end), nextCursor: end < rows.length ? String(end) : null };
}

/** `GET /work-logs`: newest date first, a page from `cursor`. */
export function workLogPage(store: InvoicingStore, cursor: string | null) {
  const sorted = [...store.workLogs].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  const p = page(sorted, cursor);
  return p && { body: { entries: p.rows, nextCursor: p.nextCursor }, nextCursor: p.nextCursor };
}

/** `GET /invoices`: newest first, a page from `cursor`. */
export function invoicePage(store: InvoicingStore, cursor: string | null) {
  const sorted = [...store.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const p = page(sorted, cursor);
  return (
    p && {
      body: { invoices: p.rows.map((r) => invoiceDto(store, r)), nextCursor: p.nextCursor },
      nextCursor: p.nextCursor,
    }
  );
}

/**
 * A create under `Idempotency-Key`: the same key and body replay the first answer, the same key
 * with another body is 422, no key runs it every time. The hash is over the parsed body, as the
 * backend's interceptor.
 */
function idempotent(
  store: InvoicingStore,
  route: string,
  key: string | undefined,
  parsedBody: unknown,
  run: () => InvoicingResult,
): InvoicingResult {
  if (!key) {
    return run();
  }
  const slot = `${route} ${key}`;
  const body = JSON.stringify(parsedBody);
  const seen = store.idempotency.get(slot);
  if (seen) {
    if (seen.body !== body) {
      return { status: 422 };
    }
    return {
      status: seen.status,
      store,
      body: seen.response,
      ...(seen.etag !== undefined && { etag: seen.etag }),
      replayed: true,
    };
  }
  const result = run();
  if (result.status === 200 || result.status === 201) {
    result.store.idempotency.set(slot, {
      body,
      status: result.status,
      response: result.body,
      ...(result.etag !== undefined && { etag: result.etag }),
    });
  }
  return result;
}

/** `PATCH /invoicing/settings`: creates the row on a first save; If-Match when sent. */
export function updateSettings(
  store: InvoicingStore,
  raw: unknown,
  ifMatch: string | undefined,
  at: Date,
): InvoicingResult {
  const parsed = UpdateInvoicingSettingsRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const current = store.settings;
  // The backend: an If-Match with no saved row, or a stale one, is a 412.
  if (
    sentIfMatch(ifMatch) !== undefined &&
    (current.updatedAt === null || stale(ifMatch, current.updatedAt))
  ) {
    return { status: 412 };
  }
  const input = parsed.data;
  const iso = at.toISOString();
  const settings = InvoicingSettingsDto.parse({
    ...current,
    id: current.id ?? randomUUID(),
    ...(input.defaultHourlyRate !== undefined && { defaultHourlyRate: input.defaultHourlyRate }),
    ...(input.businessName !== undefined && { businessName: trimmedOrNull(input.businessName) }),
    ...(input.businessAddress !== undefined && {
      businessAddress: trimmedOrNull(input.businessAddress),
    }),
    ...(input.businessEmail !== undefined && { businessEmail: trimmedOrNull(input.businessEmail) }),
    ...(input.vatNumber !== undefined && { vatNumber: trimmedOrNull(input.vatNumber) }),
    ...(input.invoicePrefix !== undefined && { invoicePrefix: input.invoicePrefix.trim() }),
    ...(input.nextInvoiceSequence !== undefined && {
      nextInvoiceSequence: input.nextInvoiceSequence,
    }),
    ...(input.defaultPaymentTermsDays !== undefined && {
      defaultPaymentTermsDays: input.defaultPaymentTermsDays,
    }),
    createdAt: current.createdAt ?? iso,
    updatedAt: nextVersion(at, current.updatedAt),
  });
  return {
    status: 200,
    store: { ...store, settings },
    body: { settings },
    etag: etagFor(settings.updatedAt ?? iso),
  };
}

/** `POST /work-logs`: the strict body, the engine's amount; under `Idempotency-Key`. */
export function createWorkLog(
  store: InvoicingStore,
  raw: unknown,
  idempotencyKey: string | undefined,
  at: Date,
): InvoicingResult {
  const parsed = CreateWorkLogEntryRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const input = parsed.data;
  return idempotent(store, "POST /work-logs", idempotencyKey, input, () => {
    const iso = at.toISOString();
    const entry = WorkLogEntryDto.parse({
      id: randomUUID(),
      date: input.date,
      description: input.description.trim(),
      hoursWorked: input.hoursWorked,
      hourlyRate: input.hourlyRate,
      amount: calculateWorkLogAmount(input.hoursWorked, input.hourlyRate),
      clientName: trimmedOrNull(input.clientName),
      incomeSource: input.incomeSource ?? "self-employed",
      invoiceId: null,
      notes: trimmedOrNull(input.notes),
      createdAt: iso,
      updatedAt: iso,
    });
    return {
      status: 201,
      store: { ...store, workLogs: [...store.workLogs, entry] },
      body: { entry },
      etag: etagFor(entry.updatedAt),
    };
  });
}

/** An entry on an invoice that is not void cannot change (409). */
function lockedBy(store: InvoicingStore, entry: WorkLogEntryDto) {
  if (entry.invoiceId === null) {
    return false;
  }
  return store.invoices.find((i) => i.id === entry.invoiceId)?.status !== "void";
}

/** `PATCH /work-logs/:id`. */
export function updateWorkLog(
  store: InvoicingStore,
  id: string,
  raw: unknown,
  ifMatch: string | undefined,
  at: Date,
): InvoicingResult {
  const parsed = UpdateWorkLogEntryRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const current = store.workLogs.find((e) => e.id === id);
  if (!current) {
    return { status: 404 };
  }
  if (stale(ifMatch, current.updatedAt)) {
    return { status: 412 };
  }
  if (lockedBy(store, current)) {
    return {
      status: 409,
      message: "This work log entry is attached to an invoice and cannot be edited.",
    };
  }
  const input = parsed.data;
  const hoursWorked = input.hoursWorked ?? current.hoursWorked;
  const hourlyRate = input.hourlyRate ?? current.hourlyRate;
  const entry = WorkLogEntryDto.parse({
    ...current,
    ...(input.date !== undefined && { date: input.date }),
    ...(input.description !== undefined && { description: input.description.trim() }),
    ...(input.clientName !== undefined && { clientName: trimmedOrNull(input.clientName) }),
    ...(input.notes !== undefined && { notes: trimmedOrNull(input.notes) }),
    hoursWorked,
    hourlyRate,
    amount: calculateWorkLogAmount(hoursWorked, hourlyRate),
    updatedAt: nextVersion(at, current.updatedAt),
  });
  return {
    status: 200,
    store: { ...store, workLogs: store.workLogs.map((e) => (e.id === id ? entry : e)) },
    body: { entry },
    etag: etagFor(entry.updatedAt),
  };
}

/** `DELETE /work-logs/:id`: `{ id }`; a billed entry is 409. */
export function deleteWorkLog(store: InvoicingStore, id: string): InvoicingResult {
  const current = store.workLogs.find((e) => e.id === id);
  if (!current) {
    return { status: 404 };
  }
  if (lockedBy(store, current)) {
    return {
      status: 409,
      message: "This work log entry is attached to an invoice and cannot be deleted.",
    };
  }
  return {
    status: 200,
    store: { ...store, workLogs: store.workLogs.filter((e) => e.id !== id) },
    body: { id },
  };
}

/** Links the entries to the invoice and takes the next number, as the backend's transaction. */
export function createInvoice(
  store: InvoicingStore,
  raw: unknown,
  idempotencyKey: string | undefined,
  at: Date,
): InvoicingResult {
  const parsed = CreateInvoiceRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const input = parsed.data;
  return idempotent(store, "POST /invoices", idempotencyKey, input, () => {
    const ids = [...new Set(input.workLogEntryIds)];
    const entries = store.workLogs.filter((e) => ids.includes(e.id));
    if (entries.length !== ids.length) {
      return {
        status: 400,
        issues: [],
        message: "One or more selected work log entries could not be found.",
      };
    }
    if (entries.some((e) => e.invoiceId !== null)) {
      return {
        status: 409,
        message: "One or more selected work log entries are already linked to an invoice.",
      };
    }
    const taken = store.invoices.map((i) => i.invoiceNumber);
    if (input.invoiceNumber !== undefined && isInvoiceNumberTaken(input.invoiceNumber, taken)) {
      return { status: 409, message: INVOICE_REFUSALS.numberTaken };
    }
    const upcoming = nextInvoiceNumberInSequence(store.settings, taken);
    const iso = at.toISOString();
    const settingsIso = store.settings.updatedAt ?? iso;
    const settings = InvoicingSettingsDto.parse({
      ...store.settings,
      id: store.settings.id ?? randomUUID(),
      nextInvoiceSequence:
        input.invoiceNumber === undefined
          ? upcoming.sequence + 1
          : store.settings.nextInvoiceSequence,
      createdAt: store.settings.createdAt ?? iso,
      updatedAt: nextVersion(at, settingsIso),
    });
    const totals = calculateInvoiceTotals(
      entries.map((e) => ({ hoursWorked: e.hoursWorked, amount: e.amount })),
      input.vatRatePct ?? null,
    );
    const row: StoredInvoice = {
      id: randomUUID(),
      invoiceNumber: input.invoiceNumber ?? upcoming.invoiceNumber,
      status: "draft",
      clientName: input.clientName.trim(),
      clientEmail: trimmedOrNull(input.clientEmail),
      clientAddress: trimmedOrNull(input.clientAddress),
      issueDate: input.issueDate,
      dueDate: input.dueDate ?? addDays(input.issueDate, store.settings.defaultPaymentTermsDays),
      paidDate: null,
      subtotal: totals.subtotal,
      vatRatePct: totals.vatRatePct,
      vatAmount: totals.vatAmount,
      total: totals.total,
      notes: trimmedOrNull(input.notes),
      taxRecordId: null,
      voidedLines: null,
      createdAt: iso,
      updatedAt: iso,
    };
    const next: InvoicingStore = {
      ...store,
      settings,
      invoices: [...store.invoices, row],
      workLogs: store.workLogs.map((e) =>
        ids.includes(e.id)
          ? { ...e, invoiceId: row.id, updatedAt: nextVersion(at, e.updatedAt) }
          : e,
      ),
    };
    return {
      status: 201,
      store: next,
      body: { invoice: invoiceDto(next, row) },
      etag: etagFor(row.updatedAt),
    };
  });
}

/**
 * The invoice after the 404 and 412 checks, or the answer to send. `claimed` says an `If-Match`
 * was checked: the backend's `claimVersion` then bumps the version even when nothing else changes.
 */
function claim(
  store: InvoicingStore,
  id: string,
  ifMatch: string | undefined,
): { row: StoredInvoice; claimed: boolean } | { answer: { status: 404 } | { status: 412 } } {
  const row = store.invoices.find((i) => i.id === id);
  if (!row) {
    return { answer: { status: 404 } };
  }
  if (stale(ifMatch, row.updatedAt)) {
    return { answer: { status: 412 } };
  }
  return { row, claimed: sentIfMatch(ifMatch) !== undefined };
}

function saved(
  store: InvoicingStore,
  row: StoredInvoice,
  workLogs: Array<WorkLogEntryDto> = store.workLogs,
  tax: Pick<Extract<InvoicingResult, { status: 200 | 201 }>, "taxRecord" | "movedTaxRecord"> = {},
): InvoicingResult {
  const next = {
    ...store,
    workLogs,
    invoices: store.invoices.map((i) => (i.id === row.id ? row : i)),
  };
  return {
    status: 200,
    store: next,
    body: { invoice: invoiceDto(next, row) },
    etag: etagFor(row.updatedAt),
    ...tax,
  };
}

/** Entries back to unbilled when their invoice is voided or deleted. */
const unlink = (store: InvoicingStore, invoiceId: string, at: Date) =>
  store.workLogs.map((e) =>
    e.invoiceId === invoiceId
      ? { ...e, invoiceId: null, updatedAt: nextVersion(at, e.updatedAt) }
      : e,
  );

/** `PATCH /invoices/:id`: drafts only. */
export function updateInvoice(
  store: InvoicingStore,
  id: string,
  raw: unknown,
  ifMatch: string | undefined,
  at: Date,
): InvoicingResult {
  const parsed = UpdateInvoiceRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const claimed = claim(store, id, ifMatch);
  if ("answer" in claimed) {
    return claimed.answer;
  }
  const current = claimed.row;
  if (current.status !== "draft") {
    return { status: 409, message: "Only draft invoices can be edited." };
  }
  const input = parsed.data;
  let workLogs = store.workLogs;
  if (input.workLogEntryIds !== undefined) {
    const ids = [...new Set(input.workLogEntryIds)];
    const chosen = store.workLogs.filter((e) => ids.includes(e.id));
    if (chosen.length !== ids.length) {
      return { status: 400, issues: [], message: "One or more work log entries were not found." };
    }
    if (chosen.some((e) => e.invoiceId !== null && e.invoiceId !== id)) {
      return { status: 409, message: "One or more work log entries are on another invoice." };
    }
    // A relinked entry gets a new version, as the backend's save bumps its `updatedAt`.
    workLogs = store.workLogs.map((e) => {
      const invoiceId = ids.includes(e.id) ? id : e.invoiceId === id ? null : e.invoiceId;
      return invoiceId === e.invoiceId
        ? e
        : { ...e, invoiceId, updatedAt: nextVersion(at, e.updatedAt) };
    });
  }
  if (
    input.invoiceNumber !== undefined &&
    isInvoiceNumberTaken(
      input.invoiceNumber,
      store.invoices.filter((i) => i.id !== id).map((i) => i.invoiceNumber),
    )
  ) {
    return { status: 409, message: INVOICE_REFUSALS.numberTaken };
  }
  const row: StoredInvoice = {
    ...current,
    ...(input.invoiceNumber !== undefined && { invoiceNumber: input.invoiceNumber }),
    ...(input.clientName !== undefined && { clientName: input.clientName.trim() }),
    ...(input.clientEmail !== undefined && { clientEmail: trimmedOrNull(input.clientEmail) }),
    ...(input.clientAddress !== undefined && {
      clientAddress: trimmedOrNull(input.clientAddress),
    }),
    ...(input.issueDate !== undefined && { issueDate: input.issueDate }),
    ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
    ...(input.vatRatePct !== undefined && { vatRatePct: input.vatRatePct }),
    ...(input.notes !== undefined && { notes: trimmedOrNull(input.notes) }),
    updatedAt: nextVersion(at, current.updatedAt),
  };
  return saved(store, row, workLogs);
}

/** `DELETE /invoices/:id`: drafts only; its entries become unbilled. */
export function deleteInvoice(store: InvoicingStore, id: string, at: Date): InvoicingResult {
  const current = store.invoices.find((i) => i.id === id);
  if (!current) {
    return { status: 404 };
  }
  if (current.status !== "draft") {
    return {
      status: 409,
      message: "Only draft invoices can be deleted. Void issued or paid invoices instead.",
    };
  }
  return {
    status: 200,
    store: {
      ...store,
      workLogs: unlink(store, id, at),
      invoices: store.invoices.filter((i) => i.id !== id),
    },
    body: { id },
  };
}

/** Each transition's strict body: `{ paidDate }` for a paid date, empty for the others. */
const TRANSITION_BODIES = {
  issue: IssueInvoiceRequest,
  "mark-paid": MarkInvoicePaidRequest,
  "change-paid-date": ChangeInvoicePaidDateRequest,
  "mark-unpaid": MarkInvoiceUnpaidRequest,
  void: VoidInvoiceRequest,
  "sync-to-tax": SyncInvoiceToTaxRequest,
} as const;

export type InvoiceTransition = keyof typeof TRANSITION_BODIES;

export const isInvoiceTransition = (value: string | undefined): value is InvoiceTransition =>
  value !== undefined && Object.hasOwn(TRANSITION_BODIES, value);

/** What a sync needs of the tax records: whether one still exists, and where a new one goes. */
export interface TaxRecordsAccess {
  userId: string;
  exists(id: string): boolean;
}

/**
 * `POST /invoices/:id/<transition>`. A sync makes one self-employed income record of the subtotal
 * before VAT, dated the paid date, and returns it as `taxRecord` for the server to keep; an invoice
 * whose record still exists is answered unchanged, so it is never added twice.
 */
export function transitionInvoice(
  store: InvoicingStore,
  id: string,
  transition: InvoiceTransition,
  raw: unknown,
  ifMatch: string | undefined,
  at: Date,
  taxRecords: TaxRecordsAccess,
): InvoicingResult {
  const parsed = TRANSITION_BODIES[transition].safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const claimed = claim(store, id, ifMatch);
  if ("answer" in claimed) {
    return claimed.answer;
  }
  const current = claimed.row;
  const version = nextVersion(at, current.updatedAt);
  switch (transition) {
    case "issue": {
      if (current.status !== "draft") {
        return { status: 409, message: "Only draft invoices can be issued." };
      }
      const entries = entriesOf(store, id);
      if (entries.length === 0) {
        return { status: 409, message: "Cannot issue an invoice with no work log entries." };
      }
      const totals = calculateInvoiceTotals(
        entries.map((e) => ({ hoursWorked: e.hoursWorked, amount: e.amount })),
        current.vatRatePct,
      );
      return saved(store, {
        ...current,
        status: "issued",
        subtotal: totals.subtotal,
        vatRatePct: totals.vatRatePct,
        vatAmount: totals.vatAmount,
        total: totals.total,
        updatedAt: version,
      });
    }
    case "mark-paid": {
      if (current.status !== "issued") {
        return { status: 409, message: "Only issued invoices can be marked as paid." };
      }
      const { paidDate } = MarkInvoicePaidRequest.parse(parsed.data);
      // As the backend: a real date, not before the issue date, not after today in London.
      if (checkPaidDate(paidDate, current.issueDate, getUkCalendarDate(at)) !== null) {
        return { status: 400, issues: [], message: "The paid date is out of range." };
      }
      return saved(store, { ...current, status: "paid", paidDate, updatedAt: version });
    }
    case "change-paid-date":
    case "mark-unpaid": {
      if (current.status !== "paid") {
        return { status: 409, message: "Only paid invoices have a payment to change." };
      }
      const paidDate =
        transition === "mark-unpaid"
          ? null
          : ChangeInvoicePaidDateRequest.parse(parsed.data).paidDate;
      if (
        paidDate !== null &&
        checkPaidDate(paidDate, current.issueDate, getUkCalendarDate(at)) !== null
      ) {
        return { status: 400, issues: [], message: "The paid date is out of range." };
      }
      const row: StoredInvoice = { ...current, paidDate, updatedAt: version };
      return saved(
        store,
        paidDate === null ? { ...row, status: "issued", taxRecordId: null } : row,
        store.workLogs,
        current.taxRecordId === null
          ? {}
          : { movedTaxRecord: { id: current.taxRecordId, date: paidDate } },
      );
    }
    case "void": {
      if (current.status !== "draft" && current.status !== "issued") {
        return { status: 409, message: "Only draft or issued invoices can be voided." };
      }
      return saved(
        store,
        {
          ...current,
          status: "void",
          voidedLines: entriesOf(store, id).map((e) => InvoiceLineDto.strip().parse(e)),
          updatedAt: version,
        },
        unlink(store, id, at),
      );
    }
    case "sync-to-tax": {
      if (current.status !== "paid") {
        return { status: 409, message: "Only paid invoices can be synced to Self Assessment." };
      }
      if (current.taxRecordId !== null && taxRecords.exists(current.taxRecordId)) {
        // Nothing is added twice; a checked If-Match still bumps the version (`claimVersion`).
        return saved(store, claimed.claimed ? { ...current, updatedAt: version } : current);
      }
      const iso = at.toISOString();
      const taxRecord = TaxRecordDto.parse({
        id: randomUUID(),
        userId: taxRecords.userId,
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: `Invoice ${current.invoiceNumber} - ${current.clientName}`,
        amount: current.subtotal,
        frequency: "one-off",
        date: current.paidDate ?? current.issueDate,
        endDate: null,
        notes: null,
        receiptFilename: null,
        receiptMimeType: null,
        accountId: null,
        hasReceipt: false,
        createdAt: iso,
        updatedAt: iso,
      });
      return saved(
        store,
        { ...current, taxRecordId: taxRecord.id, updatedAt: version },
        store.workLogs,
        { taxRecord },
      );
    }
  }
}

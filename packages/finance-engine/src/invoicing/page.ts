import { currencySymbol, moneyFormat } from "@flump/format";
/**
 * Pure invoicing page model and form helpers (E12 S23 PR A).
 *
 * Holds the calculations, filtering, defaults, request body builders, CSV
 * mapping, print model, and saved-half selector moved out of web's
 * InvoicingWorkspace so web and mobile share one source of truth.
 */

import type {
  InvoiceCsvRowInput,
  InvoiceLineInput,
  InvoiceTotals,
  InvoicingKpiSummary,
  WorkLogCsvRowInput,
} from "./index.js";
import {
  calculateInvoiceTotals,
  calculateWorkLogAmount,
  formatInvoiceNumber,
  formatInvoicesCsv,
  formatWorkLogsCsv,
  getUkTaxYearForDate,
  roundHalfUpPence,
  summarizeInvoicingKpis,
} from "./index.js";

// ---------------------------------------------------------------------------
// Shared page types (structurally compatible with @flump/api-contract DTOs)
// ---------------------------------------------------------------------------

export type InvoiceStatus = "draft" | "issued" | "paid" | "void";

export interface InvoicingPageSettings {
  defaultHourlyRate?: number | null;
  businessName?: string | null;
  businessAddress?: string | null;
  businessEmail?: string | null;
  vatNumber?: string | null;
  invoicePrefix: string;
  nextInvoiceSequence: number;
  defaultPaymentTermsDays: number;
}

export interface InvoicingPageWorkLogEntry {
  id: string;
  date: string;
  description: string;
  hoursWorked: number;
  hourlyRate: number;
  amount: number;
  clientName?: string | null;
  /**
   * The optional extra detail: kept for the person's own records, printed on an invoice only when
   * the print asks for it (`buildInvoicePrintModel`'s `showExtraDetail`).
   */
  notes?: string | null;
  invoiceId?: string | null;
  updatedAt?: string;
}

/** One line kept from a void invoice, whose entries went back to being unbilled. */
export type InvoicingPageVoidedLine = Pick<
  InvoicingPageWorkLogEntry,
  "date" | "description" | "hoursWorked" | "hourlyRate" | "amount" | "notes"
>;

export interface InvoicingPageInvoice {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  clientName: string;
  clientEmail?: string | null;
  clientAddress?: string | null;
  issueDate: string;
  dueDate: string;
  paidDate?: string | null;
  taxYear: string;
  lineCount: number;
  totalHours: number;
  subtotal: number;
  vatRatePct?: number | null;
  vatAmount: number;
  total: number;
  notes?: string | null;
  taxRecordId?: string | null;
  entries: ReadonlyArray<InvoicingPageWorkLogEntry>;
  /** A void invoice's lines as they were when it was voided; null when they were not kept. */
  voidedLines?: ReadonlyArray<InvoicingPageVoidedLine> | null;
  updatedAt?: string;
}

/** An invoice's lines: its entries, or the copy kept when it was voided. */
export function invoiceLines(
  invoice: Pick<InvoicingPageInvoice, "status" | "entries" | "voidedLines">,
): ReadonlyArray<InvoicingPageWorkLogEntry> {
  if (invoice.status !== "void") {
    return invoice.entries;
  }
  return (invoice.voidedLines ?? []).map((line, index) => ({ ...line, id: `voided-${index}` }));
}

/** True for a void invoice whose lines were not kept, so the card says so instead of "0 items". */
export function voidedLinesMissing(
  invoice: Pick<InvoicingPageInvoice, "status" | "voidedLines">,
): boolean {
  return invoice.status === "void" && !invoice.voidedLines?.length;
}

// ---------------------------------------------------------------------------
// Typing and money display rules
// ---------------------------------------------------------------------------

export const MAX_VAT_RATE_PCT = 100;

/** Parses a typed non-negative decimal string, returning null when blank or invalid. */
export function parseNonNegativeDecimal(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

// Contract limits: the bounds of the @flump/api-contract invoicing requests, checked before
// sending so a typed value the server would refuse shows a field line instead.
export const MAX_HOURS_WORKED = 10_000;
/** Money must be below this (the contract's Money: below 10 billion). */
export const MONEY_LIMIT = 10_000_000_000;
export const MAX_WORK_DESCRIPTION_LENGTH = 500;
export const MAX_CLIENT_NAME_LENGTH = 200;
export const MAX_ADDRESS_LENGTH = 500;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_VAT_NUMBER_LENGTH = 32;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_INVOICE_PREFIX_LENGTH = 20;
export const MAX_INVOICE_NUMBER_LENGTH = 50;
export const MAX_PAYMENT_TERMS_DAYS = 365;
export const MAX_NEXT_INVOICE_SEQUENCE = 999_999_999;

/** True when `v` has at most 2 decimal places (the contract's tolerance, scaled with magnitude). */
export function hasAtMostTwoDecimals(v: number): boolean {
  const scaled = v * 100;
  return Math.abs(scaled - Math.round(scaled)) <= Math.max(1e-6, Math.abs(scaled) * 1e-12);
}

/** Typed hours worked: 0 to 10,000 with at most 2 decimals, or null. */
export function parseHoursWorkedText(raw: string): number | null {
  const hours = parseNonNegativeDecimal(raw);
  return hours !== null && hours <= MAX_HOURS_WORKED && hasAtMostTwoDecimals(hours) ? hours : null;
}

/** Typed money in pounds: 0 or more, below 10 billion, at most 2 decimals, or null. */
export function parseMoneyText(raw: string): number | null {
  const amount = parseNonNegativeDecimal(raw);
  return amount !== null && amount < MONEY_LIMIT && hasAtMostTwoDecimals(amount) ? amount : null;
}

/** A typed whole number (digits only) from `min` to `max` inclusive, or null. */
export function parseWholeNumberText(raw: string, min: number, max: number): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

/** The contract's email pattern (Zod's), so the page refuses what the server would. */
const EMAIL_PATTERN =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

/** True when a typed email is blank (not set) or one the contract accepts. */
export function isValidOptionalEmailText(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed === "" || (trimmed.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(trimmed));
}

function isTooLong(raw: string | undefined, max: number): boolean {
  return raw !== undefined && raw.trim().length > max;
}

/** Parses a typed VAT percentage from 0 to 100 with at most 2 decimals, or null. */
export function parseVatRatePct(raw: string): number | null {
  const vatRate = parseNonNegativeDecimal(raw);
  return vatRate !== null && vatRate <= MAX_VAT_RATE_PCT && hasAtMostTwoDecimals(vatRate)
    ? vatRate
    : null;
}

/** True when a typed VAT rate string is empty/whitespace or a valid rate (0 to 100, 2 decimals). */
export function isValidOptionalVatRateText(raw: string): boolean {
  return raw.trim() === "" || parseVatRatePct(raw) !== null;
}

/** Whole pounds are shown without decimals; any fractional penny shows 2 decimals. */
export function invoicingMoneyFractionDigits(value: number): 0 | 2 {
  return Number.isInteger(value) ? 0 : 2;
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

export const DEFAULT_WORK_LOG_HOURS_TEXT = "1";
/** No default hourly rate is suggested when none is saved (advice boundary, ruling 8). */
export const FALLBACK_WORK_LOG_HOURLY_RATE_TEXT = "";
/** A blank invoice prefix is saved as this. */
export const DEFAULT_INVOICE_PREFIX = "INV-";

export interface WorkLogFormDefaults {
  hoursText: string;
  hourlyRateText: string;
}

/** Initial work log hours and hourly rate strings derived from saved settings. */
export function defaultWorkLogFormValues(
  settings: Pick<InvoicingPageSettings, "defaultHourlyRate">,
): WorkLogFormDefaults {
  const rate = settings.defaultHourlyRate ?? null;
  return {
    hoursText: DEFAULT_WORK_LOG_HOURS_TEXT,
    hourlyRateText: rate !== null ? String(rate) : FALLBACK_WORK_LOG_HOURLY_RATE_TEXT,
  };
}

// ---------------------------------------------------------------------------
// Work log filtering, selection, locking, and drawer split
// ---------------------------------------------------------------------------

export const WORK_LOG_BILLED_FILTERS = ["all", "unbilled", "billed"] as const;
export type WorkLogBilledFilter = (typeof WORK_LOG_BILLED_FILTERS)[number];

export const WORK_LOG_INITIAL_VISIBLE_COUNT = 8;

export function isWorkLogEntryBilled(entry: Pick<InvoicingPageWorkLogEntry, "invoiceId">): boolean {
  return entry.invoiceId != null;
}

/** Billed entries are locked to their invoice and cannot be edited, deleted, or re-selected. */
export function isWorkLogEntryLocked(entry: Pick<InvoicingPageWorkLogEntry, "invoiceId">): boolean {
  return isWorkLogEntryBilled(entry);
}

/**
 * A work log row's hours as both apps show them: always two decimal places (`2` reads `2.00`),
 * without grouping, matching web's work log table.
 */
export function formatWorkLogHours(hoursWorked: number): string {
  return hoursWorked.toFixed(2);
}

/** Computes the live line amount preview from typed hours and rate strings (null when incomplete or invalid). */
export function previewWorkLogAmount(hoursText: string, hourlyRateText: string): number | null {
  const hours = parseNonNegativeDecimal(hoursText);
  const rate = parseNonNegativeDecimal(hourlyRateText);
  if (hours === null || rate === null) {
    return null;
  }
  return calculateWorkLogAmount(hours, rate);
}

/** Filters work log entries by billed status and case-insensitive search on description or client. */
export function filterWorkLogEntries<
  T extends Pick<
    InvoicingPageWorkLogEntry,
    "invoiceId" | "description" | "clientName" | "notes" | "date"
  >,
>(
  entries: ReadonlyArray<T>,
  billedFilter: WorkLogBilledFilter,
  searchText: string,
  narrow: WorkLogNarrowing = {},
): Array<T> {
  const needle = searchText.trim().toLowerCase();
  const client = narrow.client ?? WORK_LOG_ALL_CLIENTS;
  return entries.filter((entry) => {
    if (billedFilter === "unbilled" && entry.invoiceId != null) {
      return false;
    }
    if (billedFilter === "billed" && entry.invoiceId == null) {
      return false;
    }
    if (client !== WORK_LOG_ALL_CLIENTS && workLogClientKey(entry.clientName) !== client) {
      return false;
    }
    // ISO dates compare as text. A bound left empty is open.
    if (narrow.fromDate && entry.date < narrow.fromDate) {
      return false;
    }
    if (narrow.toDate && entry.date > narrow.toDate) {
      return false;
    }
    if (needle !== "") {
      // The extra detail too: a person searches by the words they wrote.
      const hay =
        `${entry.description} ${entry.clientName ?? ""} ${entry.notes ?? ""}`.toLowerCase();
      if (!hay.includes(needle)) {
        return false;
      }
    }
    return true;
  });
}

/** The client filter's value for every client. */
export const WORK_LOG_ALL_CLIENTS = "";
/** The client filter's value for entries with no client set. */
export const WORK_LOG_NO_CLIENT = "\u0000none";

/** The client and date range a work log list is narrowed to, as both apps' filters set them. */
export interface WorkLogNarrowing {
  /** `WORK_LOG_ALL_CLIENTS`, `WORK_LOG_NO_CLIENT`, or one client's name as `listWorkLogClients` gives it. */
  client?: string;
  /** "YYYY-MM-DD", inclusive; empty or left out is open. */
  fromDate?: string;
  /** "YYYY-MM-DD", inclusive; empty or left out is open. */
  toDate?: string;
}

/** The client filter's value for one entry: its trimmed name, or `WORK_LOG_NO_CLIENT`. */
export function workLogClientKey(clientName: string | null | undefined): string {
  const name = clientName?.trim() ?? "";
  return name === "" ? WORK_LOG_NO_CLIENT : name;
}

/**
 * The client filter's choices: each client named on an entry once, A to Z (ignoring case), then
 * whether any entry has no client, so the filter offers "No client set" only when it matches.
 */
export interface WorkLogClientChoices {
  /** Each client named on an entry once, A to Z ignoring case. */
  clients: Array<string>;
  /** Some entry has no client, so "No client set" would match. */
  hasNoClient: boolean;
}

export function listWorkLogClients(
  entries: ReadonlyArray<Pick<InvoicingPageWorkLogEntry, "clientName">>,
): WorkLogClientChoices {
  const names = new Set<string>();
  let hasNoClient = false;
  for (const entry of entries) {
    const key = workLogClientKey(entry.clientName);
    if (key === WORK_LOG_NO_CLIENT) {
      hasNoClient = true;
    } else {
      names.add(key);
    }
  }
  const clients = [...names].sort((a, b) => a.localeCompare(b, "en-GB", { sensitivity: "base" }));
  return { clients, hasNoClient };
}

/**
 * The client a new invoice starts with: the one on the newest entry that names a client, or null
 * when none does. Given the unbilled entries on show, it is the client last worked for.
 */
export function newestEntryClient(
  entries: ReadonlyArray<Pick<InvoicingPageWorkLogEntry, "clientName" | "date">>,
): string | null {
  let newest: { client: string; date: string } | null = null;
  for (const entry of entries) {
    const client = workLogClientKey(entry.clientName);
    if (client !== WORK_LOG_NO_CLIENT && (newest === null || entry.date > newest.date)) {
      newest = { client, date: entry.date };
    }
  }
  return newest?.client ?? null;
}

/**
 * The client filter's value to apply: `value` while `choices` still offers it, otherwise every
 * client. A client whose entries were all deleted or billed leaves the filter, so a filter set to
 * it falls back to all clients instead of keeping a value with no matching choice.
 */
export function workLogClientFilterValue(value: string, choices: WorkLogClientChoices): string {
  if (value === WORK_LOG_NO_CLIENT) {
    return choices.hasNoClient ? value : WORK_LOG_ALL_CLIENTS;
  }
  return choices.clients.includes(value) ? value : WORK_LOG_ALL_CLIENTS;
}

/**
 * "Select all shown": with every shown unbilled entry that fits selected already (see
 * `workLogShownSelection`), clears the shown ones; otherwise adds the shown unbilled entries not
 * yet selected, in the order shown, stopping at `MAX_INVOICE_ENTRIES`. When nothing more can be
 * added (the limit is reached) it clears the shown ones too, so the box never stays stuck. Entries
 * selected but not shown stay as they are.
 */
export function toggleAllShownWorkLogSelection(
  selectedIds: ReadonlyArray<string>,
  shownUnbilledIds: ReadonlyArray<string>,
): Array<string> {
  const clearShown = () => selectedIds.filter((id) => !shownUnbilledIds.includes(id));
  if (workLogShownSelection(selectedIds, shownUnbilledIds) === "all") {
    return clearShown();
  }
  const next = [...selectedIds];
  for (const id of shownUnbilledIds) {
    if (isWorkLogSelectionFull(next.length)) {
      break;
    }
    if (!next.includes(id)) {
      next.push(id);
    }
  }
  return next.length === selectedIds.length ? clearShown() : next;
}

/**
 * How much of what is shown is selected, for the "Select all shown" box (ticked, dash or empty).
 * "all" once every shown entry that fits under `MAX_INVOICE_ENTRIES` is selected: every shown one,
 * or some of them with the selection at the limit, so a tick always means a click clears them.
 */
export function workLogShownSelection(
  selectedIds: ReadonlyArray<string>,
  shownUnbilledIds: ReadonlyArray<string>,
): "none" | "some" | "all" {
  const picked = shownUnbilledIds.filter((id) => selectedIds.includes(id)).length;
  if (picked === 0) {
    return "none";
  }
  return picked === shownUnbilledIds.length || isWorkLogSelectionFull(selectedIds.length)
    ? "all"
    : "some";
}

type InvoicePickEntry = Pick<
  InvoicingPageWorkLogEntry,
  "id" | "invoiceId" | "description" | "clientName" | "notes" | "date"
>;

/** The clients a draft invoice can be started for: those with work still to bill. */
export const listClientsToBill = (entries: ReadonlyArray<InvoicePickEntry>): WorkLogClientChoices =>
  listWorkLogClients(filterWorkLogEntries(entries, "unbilled", ""));

/** The client a draft invoice opens on: the list's own filter, else the newest work's to bill. */
export function startInvoiceClient(
  entries: ReadonlyArray<InvoicePickEntry>,
  { client = WORK_LOG_ALL_CLIENTS, fromDate, toDate }: WorkLogNarrowing,
): string {
  const chosen = workLogClientFilterValue(client, listClientsToBill(entries));
  if (chosen !== WORK_LOG_ALL_CLIENTS) {
    return chosen;
  }
  const toBill = filterWorkLogEntries(entries, "unbilled", "", { fromDate, toDate });
  return newestEntryClient(toBill) ?? WORK_LOG_ALL_CLIENTS;
}

/** A client chosen for a draft invoice: the name to bill, and their work to tick (null: no change). */
export function pickInvoiceClient(
  entries: ReadonlyArray<InvoicePickEntry>,
  { client = WORK_LOG_ALL_CLIENTS, fromDate, toDate }: WorkLogNarrowing,
): { clientName: string; workIds: Array<string> | null } {
  const chosen = workLogClientFilterValue(client, listClientsToBill(entries));
  if (chosen === WORK_LOG_ALL_CLIENTS || chosen === WORK_LOG_NO_CLIENT) {
    return { clientName: "", workIds: null };
  }
  const work = filterWorkLogEntries(entries, "unbilled", "", { client: chosen, fromDate, toDate });
  return {
    clientName: chosen,
    workIds: toggleAllShownWorkLogSelection(
      [],
      work.map((entry) => entry.id),
    ),
  };
}

/** Returns only unbilled entries whose ids appear in `selectedIds`, preserving input order. */
export function selectUnbilledWorkLogEntries<
  T extends Pick<InvoicingPageWorkLogEntry, "id" | "invoiceId">,
>(entries: ReadonlyArray<T>, selectedIds: ReadonlyArray<string>): Array<T> {
  return entries.filter((entry) => entry.invoiceId == null && selectedIds.includes(entry.id));
}

/** The most work log entries one draft invoice takes (the contract's `CreateInvoiceRequest`). */
export const MAX_INVOICE_ENTRIES = 200;

/** True when `selectedCount` entries already fill one draft invoice, so no more can be selected. */
export function isWorkLogSelectionFull(selectedCount: number): boolean {
  return selectedCount >= MAX_INVOICE_ENTRIES;
}

/**
 * Selects or clears one entry: a selected id is removed; an unselected one is added only while
 * the selection holds fewer than `MAX_INVOICE_ENTRIES`, so the selection stops at the limit.
 */
export function toggleWorkLogSelection(
  selectedIds: ReadonlyArray<string>,
  entryId: string,
): Array<string> {
  if (selectedIds.includes(entryId)) {
    return selectedIds.filter((id) => id !== entryId);
  }
  return isWorkLogSelectionFull(selectedIds.length) ? [...selectedIds] : [...selectedIds, entryId];
}

export interface WorkLogVisibleSplit<T> {
  visible: Array<T>;
  overflow: Array<T>;
  hasOverflow: boolean;
  totalCount: number;
}

/** Splits work log rows into the initial 8 visible rows and any overflow for a collapsed drawer. */
export function splitWorkLogEntries<T>(
  entries: ReadonlyArray<T>,
  limit: number = WORK_LOG_INITIAL_VISIBLE_COUNT,
): WorkLogVisibleSplit<T> {
  if (entries.length > limit) {
    return {
      visible: entries.slice(0, limit),
      overflow: entries.slice(limit),
      hasOverflow: true,
      totalCount: entries.length,
    };
  }
  return {
    visible: [...entries],
    overflow: [],
    hasOverflow: false,
    totalCount: entries.length,
  };
}

// ---------------------------------------------------------------------------
// Draft invoice preview
// ---------------------------------------------------------------------------

/** Computes draft invoice preview totals from selected unbilled entries and a typed VAT string. */
export function previewDraftInvoiceTotals(
  selectedEntries: ReadonlyArray<InvoiceLineInput>,
  vatRateText: string,
): InvoiceTotals {
  return calculateInvoiceTotals(
    selectedEntries.map((entry) => ({
      hoursWorked: entry.hoursWorked,
      amount: entry.amount,
    })),
    parseVatRatePct(vatRateText),
  );
}

/** The form two invoice numbers are compared in: trimmed, ignoring case. */
export const invoiceNumberKey = (invoiceNumber: string) => invoiceNumber.trim().toLowerCase();

/** True when one of these invoice numbers is the same as this one, ignoring case. */
export function isInvoiceNumberTaken(
  invoiceNumber: string,
  takenNumbers: ReadonlyArray<string>,
): boolean {
  const key = invoiceNumberKey(invoiceNumber);
  return takenNumbers.some((taken) => invoiceNumberKey(taken) === key);
}

/** True for a number the sequence gives: the prefix and digits. False for one typed by hand. */
export const isSequenceInvoiceNumber = (invoiceNumber: string, prefix: string): boolean =>
  invoiceNumber.length > prefix.length &&
  invoiceNumber.startsWith(prefix) &&
  invoiceNumber.slice(prefix.length).search(/\D/) === -1;

/** The next number in the sequence that no invoice has: numbers typed by hand are stepped over. */
export function nextInvoiceNumberInSequence(
  settings: Pick<InvoicingPageSettings, "invoicePrefix" | "nextInvoiceSequence">,
  takenNumbers: ReadonlyArray<string>,
): { invoiceNumber: string; sequence: number } {
  const taken = new Set(takenNumbers.map(invoiceNumberKey));
  let sequence = settings.nextInvoiceSequence;
  let invoiceNumber = formatInvoiceNumber(settings.invoicePrefix, sequence);
  while (taken.has(invoiceNumberKey(invoiceNumber))) {
    sequence += 1;
    invoiceNumber = formatInvoiceNumber(settings.invoicePrefix, sequence);
  }
  return { invoiceNumber, sequence };
}

/** The VAT number and VAT amount rows appear on the draft summary whenever a VAT rate is set. */
export function shouldShowDraftVatRow(totals: Pick<InvoiceTotals, "vatRatePct">): boolean {
  return totals.vatRatePct !== null;
}

// ---------------------------------------------------------------------------
// Invoice cards, meta line, notes, and KPI items
// ---------------------------------------------------------------------------

export type InvoiceActionKind =
  | "edit-draft"
  | "issue"
  | "mark-paid"
  | "change-paid-date"
  | "mark-unpaid"
  | "void"
  | "delete-draft"
  | "sync-to-tax"
  | "view-self-assessment"
  | "restore-draft"
  | "print";

export interface InvoiceCardActions {
  actions: Array<InvoiceActionKind>;
  canEditDraft: boolean;
  canIssue: boolean;
  canMarkPaid: boolean;
  /** Paid: its paid date can be changed, or it can go back to issued. */
  canChangePayment: boolean;
  canVoid: boolean;
  canDeleteDraft: boolean;
  /** Issued or void: an undo button puts it back to draft. */
  canRestoreDraft: boolean;
  canSyncToTax: boolean;
  isSyncedToTax: boolean;
  canPrint: boolean;
}

/** Resolves which actions an invoice card offers for its status and Self Assessment sync state. */
export function invoiceCardActions(
  invoice: Pick<InvoicingPageInvoice, "status" | "taxRecordId">,
): InvoiceCardActions {
  const isDraft = invoice.status === "draft";
  const isIssued = invoice.status === "issued";
  const isPaid = invoice.status === "paid";
  const isSyncedToTax = isPaid && Boolean(invoice.taxRecordId);
  const canSyncToTax = isPaid && !invoice.taxRecordId;

  const actions: Array<InvoiceActionKind> = [];
  const isVoid = invoice.status === "void";
  if (isDraft) {
    actions.push("edit-draft", "issue", "delete-draft");
  } else if (isIssued) {
    actions.push("mark-paid", "void", "restore-draft");
  } else if (isVoid) {
    actions.push("restore-draft");
  } else if (isPaid) {
    actions.push(
      isSyncedToTax ? "view-self-assessment" : "sync-to-tax",
      "change-paid-date",
      "mark-unpaid",
    );
  }
  actions.push("print");

  return {
    actions,
    canEditDraft: isDraft,
    canIssue: isDraft,
    canMarkPaid: isIssued,
    canChangePayment: isPaid,
    // A draft was never sent, so it is deleted, not voided (owner, 22 December 2026).
    canVoid: isIssued,
    canDeleteDraft: isDraft,
    canRestoreDraft: isIssued || isVoid,
    canSyncToTax,
    isSyncedToTax,
    canPrint: true,
  };
}

export type InvoiceMetaPart =
  | { kind: "issue-date"; date: string }
  | { kind: "issued"; date: string }
  | { kind: "due"; date: string }
  | { kind: "tax-year"; taxYear: string }
  | { kind: "paid"; date: string };

/** Returns the ordered parts of an invoice card's metadata line. */
export function invoiceMetaParts(
  invoice: Pick<InvoicingPageInvoice, "status" | "issueDate" | "dueDate" | "taxYear" | "paidDate">,
): Array<InvoiceMetaPart> {
  const parts: Array<InvoiceMetaPart> = [
    { kind: invoice.status === "draft" ? "issue-date" : "issued", date: invoice.issueDate },
    { kind: "due", date: invoice.dueDate },
    { kind: "tax-year", taxYear: invoice.taxYear },
  ];
  if (invoice.paidDate) {
    parts.push({ kind: "paid", date: invoice.paidDate });
  }
  return parts;
}

export type InvoiceNotesDisplay =
  | { hasNotes: true; text: string }
  | { hasNotes: false; text: null };

/**
 * An invoice's payment notes to display, or that it has none. Null on a void invoice, which nobody
 * should pay: nothing is shown, though the notes are kept for a restore to draft.
 */
export function resolveInvoiceNotes({
  status,
  notes,
}: Pick<InvoicingPageInvoice, "status" | "notes">): InvoiceNotesDisplay | null {
  if (status === "void") {
    return null;
  }
  return notes ? { hasNotes: true, text: notes } : { hasNotes: false, text: null };
}

export type InvoicingKpiItem =
  | {
      key: "unbilled-hours";
      hours: number;
      hoursFormatted: string;
      entryCount: number;
    }
  | {
      key: "unbilled-amount";
      amount: number;
      fractionDigits: 0 | 2;
      /** Work already on a draft, before VAT as the amount above is: not in it, and not yet sent. */
      draftAmount: number;
      draftFractionDigits: 0 | 2;
      draftCount: number;
    }
  | {
      key: "outstanding-invoices";
      amount: number;
      fractionDigits: 0 | 2;
      issuedCount: number;
    }
  | {
      key: "paid-in-tax-year";
      taxYear: string;
      amount: number;
      fractionDigits: 0 | 2;
      subtotal: number;
      subtotalFractionDigits: 0 | 2;
      paidCount: number;
    };

export type InvoicingKpiItems = readonly [
  Extract<InvoicingKpiItem, { key: "unbilled-hours" }>,
  Extract<InvoicingKpiItem, { key: "unbilled-amount" }>,
  Extract<InvoicingKpiItem, { key: "outstanding-invoices" }>,
  Extract<InvoicingKpiItem, { key: "paid-in-tax-year" }>,
];

/** Maps raw KPI totals into the 4 ordered KPI strip items with money precision rules. */
export function buildInvoicingKpiItems(kpis: InvoicingKpiSummary): InvoicingKpiItems {
  return [
    {
      key: "unbilled-hours",
      hours: kpis.unbilledHours,
      hoursFormatted: kpis.unbilledHours.toFixed(2),
      entryCount: kpis.unbilledEntryCount,
    },
    {
      key: "unbilled-amount",
      amount: kpis.unbilledAmount,
      fractionDigits: invoicingMoneyFractionDigits(kpis.unbilledAmount),
      draftAmount: kpis.draftAmount,
      draftFractionDigits: invoicingMoneyFractionDigits(kpis.draftAmount),
      draftCount: kpis.draftInvoiceCount,
    },
    {
      key: "outstanding-invoices",
      amount: kpis.outstandingAmount,
      fractionDigits: invoicingMoneyFractionDigits(kpis.outstandingAmount),
      issuedCount: kpis.outstandingInvoiceCount,
    },
    {
      key: "paid-in-tax-year",
      taxYear: kpis.taxYear,
      amount: kpis.paidInTaxYearAmount,
      fractionDigits: invoicingMoneyFractionDigits(kpis.paidInTaxYearAmount),
      subtotal: kpis.paidInTaxYearSubtotal,
      subtotalFractionDigits: invoicingMoneyFractionDigits(kpis.paidInTaxYearSubtotal),
      paidCount: kpis.paidInTaxYearCount,
    },
  ] as const;
}

// ---------------------------------------------------------------------------
// Field checks (every contract bound) and request body builders (5 write forms)
// ---------------------------------------------------------------------------

export const INVOICING_FIELD_MESSAGES = {
  workDate: "Enter a valid date worked.",
  descriptionMissing: "Enter a work description.",
  descriptionTooLong: "Keep the work description to 500 characters or fewer.",
  hours: "Enter hours worked as a number from 0 to 10,000 with up to two decimal places.",
  get rate() {
    return `Enter an hourly rate of 0 or more and below ${currencySymbol()}10 billion. It can have up to two decimal places.`;
  },
  clientNameMissing: "Enter a client name.",
  clientNameTooLong: "Keep the client name to 200 characters or fewer.",
  invoiceNumberMissing: "Enter an invoice number.",
  invoiceNumberTooLong: "Keep the invoice number to 50 characters or fewer.",
  invoiceNumberHidden: "Type the invoice number again. It has a hidden character in it.",
  clientEmail: "Enter an email address like name@example.co.uk, or leave it empty.",
  clientAddressTooLong: "Keep the client address to 500 characters or fewer.",
  vatRate: "Enter a VAT rate between 0 and 100 with up to two decimal places, or leave it empty.",
  notesTooLong: "Keep the payment notes to 2,000 characters or fewer.",
  workNotesTooLong: "Keep the extra detail to 2,000 characters or fewer.",
  get defaultHourlyRate() {
    return `Enter a default hourly rate of 0 or more and below ${currencySymbol()}10 billion. It can have up to two decimal places. You can also leave it empty.`;
  },
  businessNameTooLong: "Keep the business name to 200 characters or fewer.",
  businessAddressTooLong: "Keep the business address to 500 characters or fewer.",
  businessEmail: "Enter an email address like name@example.co.uk, or leave it empty.",
  vatNumberTooLong: "Keep the VAT number to 32 characters or fewer.",
  invoicePrefixTooLong: "Keep the invoice prefix to 20 characters or fewer.",
  nextInvoiceSequence: "Enter the next invoice number as a whole number from 1 to 999,999,999.",
  defaultPaymentTermsDays: "Enter payment terms as a whole number of days from 0 to 365.",
} as const;

// ---------------------------------------------------------------------------
// Paid date (S23 follow-ups, ruling 1, 9 December 2026)
// ---------------------------------------------------------------------------

export const PAID_DATE_MESSAGES = {
  invalid: "Enter a valid paid date.",
  afterToday: "The paid date cannot be after today.",
} as const;

/** "The paid date cannot be before the issue date, 15 Nov 2026." */
export function paidDateBeforeIssueMessage(formattedIssueDate: string): string {
  return `The paid date cannot be before the issue date, ${formattedIssueDate}.`;
}

export type PaidDateProblem = "invalid" | "beforeIssue" | "afterToday";

const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written "YYYY-MM-DD" (29 February only in a leap year). */
export function isIsoCalendarDate(raw: string): boolean {
  const match = ISO_DATE_ONLY.exec(raw);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Why a paid date would be refused, or null when it can be sent: it must be a real date, on or
 * after the issue date and on or before today (the UK calendar date). The backend's
 * markInvoicePaid applies the same check. ISO dates compare as strings.
 */
export function checkPaidDate(
  paidDate: string,
  issueDate: string,
  todayIso: string,
): PaidDateProblem | null {
  if (!isIsoCalendarDate(paidDate)) {
    return "invalid";
  }
  if (paidDate < issueDate) {
    return "beforeIssue";
  }
  if (paidDate > todayIso) {
    return "afterToday";
  }
  return null;
}

/**
 * The field line for a paid date, or null when it can be sent. `formatIssueDate` is the
 * client's date formatter (formatDate from @flump/format), which the engine does not import.
 */
export function validatePaidDate(
  paidDate: string,
  issueDate: string,
  todayIso: string,
  formatIssueDate: (isoDate: string) => string,
): string | null {
  switch (checkPaidDate(paidDate, issueDate, todayIso)) {
    case "invalid":
      return PAID_DATE_MESSAGES.invalid;
    case "beforeIssue":
      return paidDateBeforeIssueMessage(formatIssueDate(issueDate));
    case "afterToday":
      return PAID_DATE_MESSAGES.afterToday;
    default:
      return null;
  }
}

/** "It will count as paid in the 2026/27 tax year.", or null while the date is not a real date. */
export function paidDateTaxYearLine(paidDate: string): string | null {
  if (!isIsoCalendarDate(paidDate)) {
    return null;
  }
  return `It will count as paid in the ${getUkTaxYearForDate(paidDate)} tax year.`;
}

/** True when any field has a line to show. */
export function hasFieldErrors(
  errors: WorkLogFieldErrors | InvoiceFieldErrors | InvoicingSettingsFieldErrors,
): boolean {
  return Object.values(errors).some(Boolean);
}

export interface WorkLogFieldErrors {
  date?: string;
  description?: string;
  hours?: string;
  rate?: string;
  clientName?: string;
  notes?: string;
}

export interface WorkLogFieldsInput {
  /** "YYYY-MM-DD" from the date field; left out (an edit that keeps the date) is not checked. */
  date?: string;
  description: string;
  hoursText: string;
  hourlyRateText: string;
  /** Only the add form has a client name. */
  clientName?: string;
  /** The optional extra detail, on both the add and edit forms. */
  notes?: string;
}

/** One line per work log field the contract would refuse; empty when the form can be sent. */
export function validateWorkLogFields(input: WorkLogFieldsInput): WorkLogFieldErrors {
  const errors: WorkLogFieldErrors = {};
  if (input.date !== undefined && !isIsoCalendarDate(input.date)) {
    errors.date = INVOICING_FIELD_MESSAGES.workDate;
  }
  const description = input.description.trim();
  if (!description) {
    errors.description = INVOICING_FIELD_MESSAGES.descriptionMissing;
  } else if (description.length > MAX_WORK_DESCRIPTION_LENGTH) {
    errors.description = INVOICING_FIELD_MESSAGES.descriptionTooLong;
  }
  if (parseHoursWorkedText(input.hoursText) === null) {
    errors.hours = INVOICING_FIELD_MESSAGES.hours;
  }
  if (parseMoneyText(input.hourlyRateText) === null) {
    errors.rate = INVOICING_FIELD_MESSAGES.rate;
  }
  if (isTooLong(input.clientName, MAX_CLIENT_NAME_LENGTH)) {
    errors.clientName = INVOICING_FIELD_MESSAGES.clientNameTooLong;
  }
  if (isTooLong(input.notes, MAX_NOTES_LENGTH)) {
    errors.notes = INVOICING_FIELD_MESSAGES.workNotesTooLong;
  }
  return errors;
}

export interface InvoiceFieldErrors {
  invoiceNumber?: string;
  clientName?: string;
  clientEmail?: string;
  clientAddress?: string;
  vatRate?: string;
  notes?: string;
}

export interface InvoiceFieldsInput {
  clientName: string;
  vatRateText: string;
  notes: string;
  /** Only the create form has an email and address. */
  clientEmail?: string;
  clientAddress?: string;
  /** The typed invoice number; left out when the form keeps the number it has or takes the next. */
  invoiceNumber?: string;
  /** The numbers of the person's other invoices, which this one cannot repeat. */
  takenInvoiceNumbers?: ReadonlyArray<string>;
}

/** The contract's set of characters that can hide or reorder text (api-contract, invoicing.ts). */
const HIDDEN_CHARACTER =
  /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}\p{Zl}\p{Zp}\p{Co}\p{Cs}\u2800]/u;

function invoiceNumberError(
  raw: string,
  takenNumbers: ReadonlyArray<string> = [],
): string | undefined {
  const invoiceNumber = raw.trim();
  if (!invoiceNumber) {
    return INVOICING_FIELD_MESSAGES.invoiceNumberMissing;
  }
  if (invoiceNumber.length > MAX_INVOICE_NUMBER_LENGTH) {
    return INVOICING_FIELD_MESSAGES.invoiceNumberTooLong;
  }
  if (HIDDEN_CHARACTER.test(invoiceNumber)) {
    return INVOICING_FIELD_MESSAGES.invoiceNumberHidden;
  }
  return isInvoiceNumberTaken(invoiceNumber, takenNumbers)
    ? INVOICE_REFUSALS.numberTaken
    : undefined;
}

/** One line per invoice field the contract would refuse; empty when the form can be sent. */
export function validateInvoiceFields(input: InvoiceFieldsInput): InvoiceFieldErrors {
  const errors: InvoiceFieldErrors = {};
  if (input.invoiceNumber !== undefined) {
    const numberError = invoiceNumberError(input.invoiceNumber, input.takenInvoiceNumbers);
    if (numberError) {
      errors.invoiceNumber = numberError;
    }
  }
  const clientName = input.clientName.trim();
  if (!clientName) {
    errors.clientName = INVOICING_FIELD_MESSAGES.clientNameMissing;
  } else if (clientName.length > MAX_CLIENT_NAME_LENGTH) {
    errors.clientName = INVOICING_FIELD_MESSAGES.clientNameTooLong;
  }
  if (input.clientEmail !== undefined && !isValidOptionalEmailText(input.clientEmail)) {
    errors.clientEmail = INVOICING_FIELD_MESSAGES.clientEmail;
  }
  if (isTooLong(input.clientAddress, MAX_ADDRESS_LENGTH)) {
    errors.clientAddress = INVOICING_FIELD_MESSAGES.clientAddressTooLong;
  }
  if (!isValidOptionalVatRateText(input.vatRateText)) {
    errors.vatRate = INVOICING_FIELD_MESSAGES.vatRate;
  }
  if (isTooLong(input.notes, MAX_NOTES_LENGTH)) {
    errors.notes = INVOICING_FIELD_MESSAGES.notesTooLong;
  }
  return errors;
}

export interface CreateWorkLogFormInput {
  date: string;
  description: string;
  hoursText: string;
  hourlyRateText: string;
  clientName: string;
  /** The optional extra detail; empty or left out saves none. */
  notes?: string;
}

export interface CreateWorkLogPayload {
  date: string;
  description: string;
  hoursWorked: number;
  hourlyRate: number;
  clientName: string | null;
  notes?: string | null;
  incomeSource: "self-employed";
}

/** Builds the create work log request body, or null when any field breaks a contract bound. */
export function buildCreateWorkLogRequest(
  input: CreateWorkLogFormInput,
): CreateWorkLogPayload | null {
  const hours = parseHoursWorkedText(input.hoursText);
  const rate = parseMoneyText(input.hourlyRateText);
  if (hasFieldErrors(validateWorkLogFields(input)) || hours === null || rate === null) {
    return null;
  }
  return {
    date: input.date,
    description: input.description.trim(),
    hoursWorked: hours,
    hourlyRate: rate,
    clientName: input.clientName.trim() || null,
    notes: input.notes?.trim() || null,
    incomeSource: "self-employed",
  };
}

export interface UpdateWorkLogFormInput {
  description: string;
  hoursText: string;
  hourlyRateText: string;
  /** The optional extra detail; empty clears it, left out leaves the saved detail as it is. */
  notes?: string;
}

export interface UpdateWorkLogPayload {
  description: string;
  hoursWorked: number;
  hourlyRate: number;
  notes?: string | null;
}

/** Builds the update work log request body, or null when any field breaks a contract bound. */
export function buildUpdateWorkLogRequest(
  input: UpdateWorkLogFormInput,
): UpdateWorkLogPayload | null {
  const hours = parseHoursWorkedText(input.hoursText);
  const rate = parseMoneyText(input.hourlyRateText);
  if (hasFieldErrors(validateWorkLogFields(input)) || hours === null || rate === null) {
    return null;
  }
  return {
    description: input.description.trim(),
    hoursWorked: hours,
    hourlyRate: rate,
    ...(input.notes !== undefined && { notes: input.notes.trim() || null }),
  };
}

export interface CreateInvoiceFormInput {
  selectedEntryIds: ReadonlyArray<string>;
  clientName: string;
  clientEmail: string;
  clientAddress: string;
  issueDate: string;
  vatRateText: string;
  notes: string;
  /** The invoice's own number; blank or left out takes the next in the sequence. */
  invoiceNumber?: string;
  takenInvoiceNumbers?: ReadonlyArray<string>;
}

export interface CreateInvoicePayload {
  workLogEntryIds: Array<string>;
  clientName: string;
  clientEmail: string | null;
  clientAddress: string | null;
  issueDate: string;
  vatRatePct: number | null;
  notes: string | null;
  invoiceNumber?: string;
}

/** Builds the create draft invoice request body, or null when incomplete or out of bounds. */
export function buildCreateInvoiceRequest(
  input: CreateInvoiceFormInput,
): CreateInvoicePayload | null {
  const invoiceNumber = input.invoiceNumber?.trim() || undefined;
  if (
    input.selectedEntryIds.length === 0 ||
    input.selectedEntryIds.length > MAX_INVOICE_ENTRIES ||
    hasFieldErrors(validateInvoiceFields({ ...input, invoiceNumber }))
  ) {
    return null;
  }
  return {
    workLogEntryIds: [...input.selectedEntryIds],
    clientName: input.clientName.trim(),
    clientEmail: input.clientEmail.trim() || null,
    clientAddress: input.clientAddress.trim() || null,
    issueDate: input.issueDate,
    vatRatePct: parseVatRatePct(input.vatRateText),
    notes: input.notes.trim() || null,
    ...(invoiceNumber !== undefined && { invoiceNumber }),
  };
}

export interface UpdateInvoiceFormInput {
  clientName: string;
  vatRateText: string;
  notes: string;
  /** The typed number; left out when it is the one the draft has. */
  invoiceNumber?: string;
  takenInvoiceNumbers?: ReadonlyArray<string>;
}

export interface UpdateInvoicePayload {
  clientName: string;
  vatRatePct: number | null;
  notes: string | null;
  invoiceNumber?: string;
}

/** Builds the update draft invoice request body, or null when out of bounds. */
export function buildUpdateInvoiceRequest(
  input: UpdateInvoiceFormInput,
): UpdateInvoicePayload | null {
  if (hasFieldErrors(validateInvoiceFields(input))) {
    return null;
  }
  return {
    clientName: input.clientName.trim(),
    vatRatePct: parseVatRatePct(input.vatRateText),
    notes: input.notes.trim() || null,
    ...(input.invoiceNumber !== undefined && { invoiceNumber: input.invoiceNumber.trim() }),
  };
}

export interface UpdateInvoicingSettingsFormInput {
  defaultHourlyRateText: string;
  businessName: string;
  businessAddress: string;
  businessEmail: string;
  vatNumber: string;
  invoicePrefix: string;
  nextInvoiceSequenceText: string;
  defaultPaymentTermsDaysText: string;
}

export interface InvoicingSettingsFieldErrors {
  defaultHourlyRate?: string;
  businessName?: string;
  businessAddress?: string;
  businessEmail?: string;
  vatNumber?: string;
  invoicePrefix?: string;
  nextInvoiceSequence?: string;
  defaultPaymentTermsDays?: string;
}

/** One line per settings field the contract would refuse; empty when the form can be sent. */
export function validateInvoicingSettingsFields(
  input: UpdateInvoicingSettingsFormInput,
): InvoicingSettingsFieldErrors {
  const errors: InvoicingSettingsFieldErrors = {};
  // Empty clears the default rate; anything typed must read as a rate.
  if (
    input.defaultHourlyRateText.trim() !== "" &&
    parseMoneyText(input.defaultHourlyRateText) === null
  ) {
    errors.defaultHourlyRate = INVOICING_FIELD_MESSAGES.defaultHourlyRate;
  }
  if (isTooLong(input.businessName, MAX_CLIENT_NAME_LENGTH)) {
    errors.businessName = INVOICING_FIELD_MESSAGES.businessNameTooLong;
  }
  if (isTooLong(input.businessAddress, MAX_ADDRESS_LENGTH)) {
    errors.businessAddress = INVOICING_FIELD_MESSAGES.businessAddressTooLong;
  }
  if (!isValidOptionalEmailText(input.businessEmail)) {
    errors.businessEmail = INVOICING_FIELD_MESSAGES.businessEmail;
  }
  if (isTooLong(input.vatNumber, MAX_VAT_NUMBER_LENGTH)) {
    errors.vatNumber = INVOICING_FIELD_MESSAGES.vatNumberTooLong;
  }
  if (isTooLong(input.invoicePrefix, MAX_INVOICE_PREFIX_LENGTH)) {
    errors.invoicePrefix = INVOICING_FIELD_MESSAGES.invoicePrefixTooLong;
  }
  if (parseWholeNumberText(input.nextInvoiceSequenceText, 1, MAX_NEXT_INVOICE_SEQUENCE) === null) {
    errors.nextInvoiceSequence = INVOICING_FIELD_MESSAGES.nextInvoiceSequence;
  }
  if (parseWholeNumberText(input.defaultPaymentTermsDaysText, 0, MAX_PAYMENT_TERMS_DAYS) === null) {
    errors.defaultPaymentTermsDays = INVOICING_FIELD_MESSAGES.defaultPaymentTermsDays;
  }
  return errors;
}

export interface UpdateInvoicingSettingsPayload {
  defaultHourlyRate: number | null;
  businessName: string | null;
  businessAddress: string | null;
  businessEmail: string | null;
  vatNumber: string | null;
  invoicePrefix: string;
  nextInvoiceSequence: number;
  defaultPaymentTermsDays: number;
}

/**
 * Builds the invoicing settings PATCH body, or null when any field breaks a contract bound.
 * A blank prefix is saved as "INV-"; unreadable numbering or terms are never guessed.
 */
export function buildUpdateInvoicingSettingsRequest(
  input: UpdateInvoicingSettingsFormInput,
): UpdateInvoicingSettingsPayload | null {
  const seq = parseWholeNumberText(input.nextInvoiceSequenceText, 1, MAX_NEXT_INVOICE_SEQUENCE);
  const terms = parseWholeNumberText(input.defaultPaymentTermsDaysText, 0, MAX_PAYMENT_TERMS_DAYS);
  if (hasFieldErrors(validateInvoicingSettingsFields(input)) || seq === null || terms === null) {
    return null;
  }
  return {
    defaultHourlyRate: parseMoneyText(input.defaultHourlyRateText),
    businessName: input.businessName.trim() || null,
    businessAddress: input.businessAddress.trim() || null,
    businessEmail: input.businessEmail.trim() || null,
    vatNumber: input.vatNumber.trim() || null,
    invoicePrefix: input.invoicePrefix.trim() || DEFAULT_INVOICE_PREFIX,
    nextInvoiceSequence: seq,
    defaultPaymentTermsDays: terms,
  };
}

// ---------------------------------------------------------------------------
// CSV row mapping and exports
// ---------------------------------------------------------------------------

export interface CsvExportArtifact {
  fileName: string;
  content: string;
}

export function workLogsCsvFileName(todayIso: string): string {
  return `work-log-${todayIso}.csv`;
}

export function invoicesCsvFileName(todayIso: string): string {
  return `invoices-${todayIso}.csv`;
}

export function mapWorkLogsToCsvRows(
  entries: ReadonlyArray<InvoicingPageWorkLogEntry>,
  invoiceNumberById: ReadonlyMap<string, string>,
): Array<WorkLogCsvRowInput> {
  return entries.map((entry) => ({
    date: entry.date,
    description: entry.description,
    hoursWorked: entry.hoursWorked,
    hourlyRate: entry.hourlyRate,
    amount: entry.amount,
    invoiceNumber: entry.invoiceId ? (invoiceNumberById.get(entry.invoiceId) ?? null) : null,
    status: entry.invoiceId ? "billed" : "unbilled",
    clientName: entry.clientName,
  }));
}

export function buildWorkLogsCsvExport(
  entries: ReadonlyArray<InvoicingPageWorkLogEntry>,
  invoiceNumberById: ReadonlyMap<string, string>,
  todayIso: string,
): CsvExportArtifact {
  return {
    fileName: workLogsCsvFileName(todayIso),
    content: formatWorkLogsCsv(mapWorkLogsToCsvRows(entries, invoiceNumberById)),
  };
}

export function mapInvoicesToCsvRows(
  invoices: ReadonlyArray<InvoicingPageInvoice>,
): Array<InvoiceCsvRowInput> {
  return invoices.map((inv) => ({
    invoiceNumber: inv.invoiceNumber,
    status: inv.status,
    clientName: inv.clientName,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    paidDate: inv.paidDate,
    taxYear: inv.taxYear,
    totalHours: inv.totalHours,
    subtotal: inv.subtotal,
    vatRatePct: inv.vatRatePct,
    vatAmount: inv.vatAmount,
    total: inv.total,
  }));
}

export function buildInvoicesCsvExport(
  invoices: ReadonlyArray<InvoicingPageInvoice>,
  todayIso: string,
): CsvExportArtifact {
  return {
    fileName: invoicesCsvFileName(todayIso),
    content: formatInvoicesCsv(mapInvoicesToCsvRows(invoices)),
  };
}

// ---------------------------------------------------------------------------
// Print sheet model
// ---------------------------------------------------------------------------

export const DEFAULT_PRINT_BUSINESS_NAME = "Self-employed invoice";

/**
 * The phone's PDF of one invoice (S23 follow-ups ruling 3): `invoice-INV-0001.pdf`. The prefix is
 * typed by the person, so anything but ASCII letters and digits becomes one hyphen; a number with
 * none left gives `invoice.pdf`. The app checks the name against this shape before it is used.
 */
export function invoicePdfFileName(invoiceNumber: string): string {
  // Built from the letter-and-digit runs, so no pattern ever has to trim hyphens (a trimming
  // pattern is slow on long runs of them).
  let slug = "";
  for (const part of invoiceNumber.split(/[^A-Za-z0-9]/)) {
    if (!part) {
      continue;
    }
    const next = slug ? `${slug}-${part}` : part;
    if (next.length > 60) {
      slug = next.slice(0, 60);
      break;
    }
    slug = next;
  }
  if (slug.endsWith("-")) {
    slug = slug.slice(0, -1);
  }
  return slug ? `invoice-${slug}.pdf` : "invoice.pdf";
}

export interface InvoicePrintLineItem {
  id: string;
  date: string;
  description: string;
  /**
   * The entry's extra detail (its work log notes), trimmed, printed in small text under the
   * description. Null unless the print was asked to show extra detail and the entry has some.
   */
  detail: string | null;
  hoursWorked: number;
  hoursFormatted: string;
  hourlyRate: number;
  /** The line's rate with pence ("£36.00"), for a Rate column (`formatInvoicePrintMoney`). */
  hourlyRateFormatted: string;
  amount: number;
  /** The line's amount with pence ("£180.00"). */
  amountFormatted: string;
}

const invoiceMoneyFormat = () => moneyFormat(2);

/**
 * Money on a printed invoice, web's print sheet and the phone's PDF alike: always pounds and pence
 * ("£36.00", "£1,250.50"), whole pounds included, because an invoice is a document that is
 * reconciled to the penny. Rounded half-up to the penny as invoices round money; a negative shows
 * the hyphen-minus ("-£5.00") and anything that rounds to zero shows "£0.00". The rest of the app
 * keeps `invoicingMoneyFractionDigits` (whole pounds when the value is whole).
 */
export function formatInvoicePrintMoney(value: number): string {
  const pence = roundHalfUpPence(Math.abs(value));
  const sign = value < 0 && pence !== 0 ? "-" : "";
  return `${sign}${invoiceMoneyFormat().format(pence)}`;
}

let vatPercentFormatter: Intl.NumberFormat | undefined;
const vatPercentFormat = () =>
  (vatPercentFormatter ??= new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }));

/**
 * The VAT row's label, shared by web (the print sheet, the draft preview, the invoice card) and
 * the phone (its PDF and draft form): "VAT (20%)", "VAT (17.5%)". The rate is formatted en-GB.
 */
export function invoiceVatRateLabel(vatRatePct: number): string {
  return `VAT (${vatPercentFormat().format(vatRatePct)}%)`;
}

/**
 * How the invoice shows its hourly rate: `single` when every line bills the same rate (shown once,
 * near the table, with no Rate column), `perLine` when the lines' rates differ (a Rate column),
 * `none` when the invoice has no lines (a void invoice whose lines were not kept).
 */
export type InvoiceRateDisplay =
  | { kind: "single"; hourlyRate: number; hourlyRateFormatted: string }
  | { kind: "perLine" }
  | { kind: "none" };

/** A rate in whole pence, rounded half-up as invoices round money. */
const ratePence = (rate: number) => Math.round(roundHalfUpPence(rate) * 100);

/**
 * Decides how an invoice shows its rate from its lines' hourly rates. Rates are compared in whole
 * pence, so 36 and 36.004 (both £36.00 once rounded) count as the same rate.
 */
export function invoiceRateDisplay(
  lines: ReadonlyArray<Pick<InvoicePrintLineItem, "hourlyRate">>,
): InvoiceRateDisplay {
  const first = lines[0];
  if (!first) {
    return { kind: "none" };
  }
  const firstPence = ratePence(first.hourlyRate);
  return lines.every((line) => ratePence(line.hourlyRate) === firstPence)
    ? {
        kind: "single",
        hourlyRate: roundHalfUpPence(first.hourlyRate),
        hourlyRateFormatted: formatInvoicePrintMoney(first.hourlyRate),
      }
    : { kind: "perLine" };
}

export interface InvoicePrintModel {
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paidDate: string | null;
  businessName: string;
  businessAddress: string | null;
  businessEmail: string | null;
  vatNumber: string | null;
  clientName: string;
  clientEmail: string | null;
  clientAddress: string | null;
  lines: Array<InvoicePrintLineItem>;
  /** The rate once (no Rate column) or a Rate column (`invoiceRateDisplay`). */
  rate: InvoiceRateDisplay;
  /** Whether any line has extra detail to show, so the "Show extra detail" choice means something. */
  hasExtraDetail: boolean;
  /** The invoice's total hours, to 2 decimal places ("15.25"); null when it has no lines. */
  totalHoursFormatted: string | null;
  subtotal: number;
  showVat: boolean;
  vatRatePct: number | null;
  /** "VAT (20%)" (`invoiceVatRateLabel`); null when the invoice charges no VAT. */
  vatLabel: string | null;
  vatAmount: number;
  total: number;
  /** The subtotal, VAT and total with pence (`formatInvoicePrintMoney`). */
  subtotalFormatted: string;
  vatAmountFormatted: string;
  totalFormatted: string;
  /** The payment details; null on a void invoice, which nobody should pay. */
  notes: string | null;
}

export interface InvoicePrintOptions {
  /** Print each line's extra detail (its work log notes) under its description. Off by default. */
  showExtraDetail?: boolean;
}

/** A line's extra detail, trimmed; null when it has none. */
const lineDetail = (notes: string | null | undefined): string | null => {
  const trimmed = notes?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/** Whether any of these entries has extra detail (non-blank notes) an invoice could show. */
export function invoiceHasExtraDetail(
  entries: ReadonlyArray<Pick<InvoicingPageWorkLogEntry, "notes">>,
): boolean {
  return entries.some((entry) => lineDetail(entry.notes) !== null);
}

/**
 * Builds the printable invoice view model with the business name fallback. Extra detail prints
 * only when `options.showExtraDetail` is set; without it an invoice shows the descriptions alone.
 */
export function buildInvoicePrintModel(
  invoice: InvoicingPageInvoice,
  settings: Pick<
    InvoicingPageSettings,
    "businessName" | "businessAddress" | "businessEmail" | "vatNumber"
  >,
  options: InvoicePrintOptions = {},
): InvoicePrintModel {
  const showExtraDetail = options.showExtraDetail === true;
  const printedLines = invoiceLines(invoice);
  const lines = printedLines.map((line) => ({
    id: line.id,
    date: line.date,
    description: line.description,
    detail: showExtraDetail ? lineDetail(line.notes) : null,
    hoursWorked: line.hoursWorked,
    hoursFormatted: formatWorkLogHours(line.hoursWorked),
    hourlyRate: line.hourlyRate,
    hourlyRateFormatted: formatInvoicePrintMoney(line.hourlyRate),
    amount: line.amount,
    amountFormatted: formatInvoicePrintMoney(line.amount),
  }));
  const vatRatePct = invoice.vatRatePct ?? null;
  return {
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    paidDate: invoice.paidDate || null,
    businessName: settings.businessName ?? DEFAULT_PRINT_BUSINESS_NAME,
    businessAddress: settings.businessAddress || null,
    businessEmail: settings.businessEmail || null,
    vatNumber: settings.vatNumber || null,
    clientName: invoice.clientName,
    clientEmail: invoice.clientEmail || null,
    clientAddress: invoice.clientAddress || null,
    lines,
    rate: invoiceRateDisplay(lines),
    hasExtraDetail: invoiceHasExtraDetail(printedLines),
    // The invoice's own hours total (`calculateInvoiceTotals`, as the invoice card shows it).
    totalHoursFormatted: lines.length > 0 ? formatWorkLogHours(invoice.totalHours) : null,
    subtotal: invoice.subtotal,
    showVat: vatRatePct !== null,
    vatRatePct,
    vatLabel: vatRatePct === null ? null : invoiceVatRateLabel(vatRatePct),
    vatAmount: invoice.vatAmount,
    total: invoice.total,
    subtotalFormatted: formatInvoicePrintMoney(invoice.subtotal),
    vatAmountFormatted: formatInvoicePrintMoney(invoice.vatAmount),
    totalFormatted: formatInvoicePrintMoney(invoice.total),
    notes: resolveInvoiceNotes(invoice)?.text ?? null,
  };
}

// ---------------------------------------------------------------------------
// Saved-half page selector
// ---------------------------------------------------------------------------

export interface InvoicingPageSavedInvoice<I extends InvoicingPageInvoice = InvoicingPageInvoice> {
  invoice: I;
  metaParts: Array<InvoiceMetaPart>;
  notes: InvoiceNotesDisplay | null;
  actions: InvoiceCardActions;
  showVat: boolean;
}

export interface InvoicingPageSaved<I extends InvoicingPageInvoice = InvoicingPageInvoice> {
  currentTaxYear: string;
  kpis: InvoicingKpiSummary;
  kpiItems: InvoicingKpiItems;
  nextInvoiceNumber: string;
  workLogDefaults: WorkLogFormDefaults;
  invoiceNumberById: Map<string, string>;
  invoiceCount: number;
  invoices: Array<InvoicingPageSavedInvoice<I>>;
}

/** Builds the saved half of the invoicing page from settings, work logs, invoices, and todayIso. */
export function selectInvoicingPage<
  E extends InvoicingPageWorkLogEntry,
  I extends InvoicingPageInvoice,
>(
  settings: InvoicingPageSettings,
  entries: ReadonlyArray<E>,
  invoices: ReadonlyArray<I>,
  today: string,
): InvoicingPageSaved<I> {
  const currentTaxYear = getUkTaxYearForDate(today);
  const kpis = summarizeInvoicingKpis(entries, invoices, currentTaxYear);
  const kpiItems = buildInvoicingKpiItems(kpis);
  const { invoiceNumber: nextInvoiceNumber } = nextInvoiceNumberInSequence(
    settings,
    invoices.map((invoice) => invoice.invoiceNumber),
  );
  const workLogDefaults = defaultWorkLogFormValues(settings);
  const invoiceNumberById = new Map(invoices.map((inv) => [inv.id, inv.invoiceNumber]));
  const invoiceCards = invoices.map((invoice) => ({
    invoice,
    metaParts: invoiceMetaParts(invoice),
    notes: resolveInvoiceNotes(invoice),
    actions: invoiceCardActions(invoice),
    showVat: invoice.vatRatePct != null,
  }));

  return {
    currentTaxYear,
    kpis,
    kpiItems,
    nextInvoiceNumber,
    workLogDefaults,
    invoiceNumberById,
    invoiceCount: invoices.length,
    invoices: invoiceCards,
  };
}

/** Why a void cannot be put back to draft; the server refuses with these words and the apps show them as they are. */
export const INVOICE_RESTORE_REFUSALS = {
  nothingKept:
    "This invoice was voided before Flump kept its work entries, so it cannot be restored. Create a new draft from the entries instead.",
  entryDeleted:
    "A work entry from this invoice has been deleted since it was voided, so it cannot be restored.",
  entryOnAnotherInvoice:
    "A work entry from this invoice is now on another invoice. Take it off that invoice, then restore this one.",
} as const;

/** Why an invoice number or payment change is refused; the server and both apps use these words. */
export const INVOICE_REFUSALS = {
  numberTaken: "You already have an invoice with this number. Enter a different one.",
  recordHasReceipt:
    "Its Self Assessment record has a receipt attached. Remove the receipt in Self Assessment, then mark this invoice as not paid.",
  recordChanged:
    "Its Self Assessment record has been changed, so it no longer matches this invoice. Change or delete that record in Self Assessment first.",
} as const;

const SHOWN_REFUSALS: ReadonlyArray<string> = [
  ...Object.values(INVOICE_RESTORE_REFUSALS),
  ...Object.values(INVOICE_REFUSALS),
];

/** The server's reason when it is one of the lines above, or null: other server text is never shown. */
export function shownInvoiceRefusal(message: unknown): string | null {
  return SHOWN_REFUSALS.find((line) => line === message) ?? null;
}

// ---------------------------------------------------------------------------
// Work timer (owner, 21 Dec 2026: start and stop a timer, one at a time)
// ---------------------------------------------------------------------------

/** The words the timer shows on web and phone, one source for both. */
export const WORK_TIMER_COPY = {
  title: "Timer",
  startButton: "Start timer",
  startTitle: "Start a timer",
  startDescription:
    "The timer keeps running if you close Flump. When you stop it, the time is saved to your work log.",
  taskLabel: "Time for",
  newTask: "A new task",
  descriptionLabel: "What are you working on?",
  clientLabel: "Client (optional)",
  rateLabel: "Hourly rate",
  startedLabel: "Started",
  startConfirm: "Start timer",
  cancel: "Cancel",
  runningTitle: "Timer running",
  addsToNewEntry: "Saves as a new work log entry.",
  stop: "Stop and save",
  discard: "Discard",
  discardTitle: "Discard this timer?",
  discardDescription: "The time on it will not be saved to your work log.",
  discardConfirm: "Discard timer",
  longRun:
    "This timer has been running for over 10 hours. If you forgot to stop it, you can change the hours after you save.",
  alreadyRunning: "A timer is already running. Stop it before starting another.",
  needsConnection:
    "Starting or stopping the timer needs a connection. A running timer keeps running meanwhile.",
  startFailed: "The timer could not start. Try again.",
  stopFailed: "The timer could not stop. It is still running, so try again.",
  discardFailed: "The timer could not be discarded. Try again.",
  alreadyStopped: "This timer was already stopped or discarded, perhaps on another device.",
} as const;

/** How long ago a timer may be started from the form, in minutes ("Started" choices). */
export const WORK_TIMER_STARTED_AGO_MINUTES = [0, 5, 15, 30, 60] as const;
export type WorkTimerStartedAgo = (typeof WORK_TIMER_STARTED_AGO_MINUTES)[number];

/** "Now", "5 minutes ago", "1 hour ago". */
export function workTimerStartedAgoLabel(minutes: WorkTimerStartedAgo): string {
  if (minutes === 0) {
    return "Now";
  }
  return minutes === 60 ? "1 hour ago" : `${minutes} minutes ago`;
}

/** The "Time for" choice of an unbilled entry: "Logo design, Acme (20 Dec 2026)". */
export function workTimerEntryLabel(
  entry: Pick<InvoicingPageWorkLogEntry, "description" | "clientName">,
  formattedDate: string,
): string {
  const client = entry.clientName?.trim();
  return client
    ? `${entry.description}, ${client} (${formattedDate})`
    : `${entry.description} (${formattedDate})`;
}

/** The running timer's task line: "Logo design for Acme", or the description alone. */
export function workTimerTaskLine(timer: {
  description: string;
  clientName?: string | null;
}): string {
  const client = timer.clientName?.trim();
  return client ? `${timer.description} for ${client}` : timer.description;
}

/** The line under a running timer started from an entry: "Adds to the entry from 20 Dec 2026." */
export function workTimerAddsToLine(formattedDate: string): string {
  return `Adds to the entry from ${formattedDate}.`;
}

/** The line after a stop: "Saved 1.25 hours to Logo design." */
export function workTimerSavedLine(hoursAdded: number, description: string): string {
  const hours = formatWorkLogHours(hoursAdded);
  return `Saved ${hours} ${hoursAdded === 1 ? "hour" : "hours"} to ${description}.`;
}

export interface StartWorkTimerFormInput {
  /** The unbilled entry to add the time to, or null for a new task. */
  entryId: string | null;
  description: string;
  clientName: string;
  hourlyRateText: string;
  startedAgoMinutes: WorkTimerStartedAgo;
}

export interface StartWorkTimerFieldErrors {
  description?: string;
  rate?: string;
  clientName?: string;
}

/** The start form's field lines: a new task needs a description and a rate; an entry needs none. */
export function validateStartWorkTimerFields(
  input: StartWorkTimerFormInput,
): StartWorkTimerFieldErrors {
  if (input.entryId !== null) {
    return {};
  }
  const { description, rate, clientName } = validateWorkLogFields({
    description: input.description,
    hoursText: "0",
    hourlyRateText: input.hourlyRateText,
    clientName: input.clientName,
  });
  const errors: StartWorkTimerFieldErrors = {};
  if (description) {
    errors.description = description;
  }
  if (rate) {
    errors.rate = rate;
  }
  if (clientName) {
    errors.clientName = clientName;
  }
  return errors;
}

export type StartWorkTimerPayload =
  | { workLogEntryId: string; startedMinutesAgo?: number }
  | {
      description: string;
      clientName: string | null;
      hourlyRate: number;
      startedMinutesAgo?: number;
    };

/**
 * The start request, or null when a field breaks a rule. A start "now" sends no time; an earlier
 * start sends the minutes, which the server counts back from its own clock, so a device clock
 * that is off does not move the start.
 */
export function buildStartWorkTimerRequest(
  input: StartWorkTimerFormInput,
): StartWorkTimerPayload | null {
  const startedAt =
    input.startedAgoMinutes === 0 ? {} : { startedMinutesAgo: input.startedAgoMinutes };
  if (input.entryId !== null) {
    return { workLogEntryId: input.entryId, ...startedAt };
  }
  const rate = parseMoneyText(input.hourlyRateText);
  if (hasFieldErrors(validateStartWorkTimerFields(input)) || rate === null) {
    return null;
  }
  return {
    description: input.description.trim(),
    clientName: input.clientName.trim() || null,
    hourlyRate: rate,
    ...startedAt,
  };
}

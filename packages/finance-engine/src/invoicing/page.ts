/**
 * Pure invoicing page model and form helpers (E12 S23 PR A).
 *
 * Holds the calculations, filtering, defaults, request body builders, CSV
 * mapping, print model, and saved-half selector moved out of web's
 * InvoicingWorkspace so web and mobile share one source of truth.
 */

import {
  calculateInvoiceTotals,
  calculateWorkLogAmount,
  formatInvoiceNumber,
  formatInvoicesCsv,
  formatWorkLogsCsv,
  getUkTaxYearForDate,
  summarizeInvoicingKpis,
} from "./index.js";
import type {
  InvoiceCsvRowInput,
  InvoiceLineInput,
  InvoiceTotals,
  InvoicingKpiSummary,
  WorkLogCsvRowInput,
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
  invoiceId?: string | null;
  updatedAt?: string;
}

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
  updatedAt?: string;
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

/** Parses a typed VAT percentage bounded to 0..100 inclusive, or null when unset or out of range. */
export function parseVatRatePct(raw: string): number | null {
  const vatRate = parseNonNegativeDecimal(raw);
  return vatRate !== null && vatRate <= MAX_VAT_RATE_PCT ? vatRate : null;
}

/** True when a typed VAT rate string is empty/whitespace or a valid number from 0 to 100. */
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
export const DEFAULT_INVOICE_PREFIX = "INV-";
export const DEFAULT_NEXT_INVOICE_SEQUENCE = 1;
export const DEFAULT_PAYMENT_TERMS_DAYS = 30;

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
  T extends Pick<InvoicingPageWorkLogEntry, "invoiceId" | "description" | "clientName">,
>(entries: ReadonlyArray<T>, billedFilter: WorkLogBilledFilter, searchText: string): Array<T> {
  const needle = searchText.trim().toLowerCase();
  return entries.filter((entry) => {
    if (billedFilter === "unbilled" && entry.invoiceId != null) {
      return false;
    }
    if (billedFilter === "billed" && entry.invoiceId == null) {
      return false;
    }
    if (needle !== "") {
      const hay = `${entry.description} ${entry.clientName ?? ""}`.toLowerCase();
      if (!hay.includes(needle)) {
        return false;
      }
    }
    return true;
  });
}

/** Returns only unbilled entries whose ids appear in `selectedIds`, preserving input order. */
export function selectUnbilledWorkLogEntries<
  T extends Pick<InvoicingPageWorkLogEntry, "id" | "invoiceId">,
>(entries: ReadonlyArray<T>, selectedIds: ReadonlyArray<string>): Array<T> {
  return entries.filter((entry) => entry.invoiceId == null && selectedIds.includes(entry.id));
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

/** Formats the next invoice number preview from saved prefix and sequence settings. */
export function previewNextInvoiceNumber(
  settings: Pick<InvoicingPageSettings, "invoicePrefix" | "nextInvoiceSequence">,
): string {
  return formatInvoiceNumber(settings.invoicePrefix, settings.nextInvoiceSequence);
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
  | "void"
  | "delete-draft"
  | "sync-to-tax"
  | "view-self-assessment"
  | "print";

export interface InvoiceCardActions {
  actions: Array<InvoiceActionKind>;
  canEditDraft: boolean;
  canIssue: boolean;
  canMarkPaid: boolean;
  canVoid: boolean;
  canDeleteDraft: boolean;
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
  if (isDraft) {
    actions.push("edit-draft", "issue", "void", "delete-draft");
  } else if (isIssued) {
    actions.push("mark-paid", "void");
  } else if (isPaid) {
    actions.push(isSyncedToTax ? "view-self-assessment" : "sync-to-tax");
  }
  actions.push("print");

  return {
    actions,
    canEditDraft: isDraft,
    canIssue: isDraft,
    canMarkPaid: isIssued,
    canVoid: isDraft || isIssued,
    canDeleteDraft: isDraft,
    canSyncToTax,
    isSyncedToTax,
    canPrint: true,
  };
}

export type InvoiceMetaPart =
  | { kind: "issued"; date: string }
  | { kind: "due"; date: string }
  | { kind: "tax-year"; taxYear: string }
  | { kind: "paid"; date: string };

/** Returns the ordered parts of an invoice card's metadata line. */
export function invoiceMetaParts(
  invoice: Pick<InvoicingPageInvoice, "issueDate" | "dueDate" | "taxYear" | "paidDate">,
): Array<InvoiceMetaPart> {
  const parts: Array<InvoiceMetaPart> = [
    { kind: "issued", date: invoice.issueDate },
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

/** Returns whether an invoice has non-empty payment notes to display, or should show the fallback. */
export function resolveInvoiceNotes(notes: string | null | undefined): InvoiceNotesDisplay {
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
// Request body builders (5 write forms)
// ---------------------------------------------------------------------------

export interface CreateWorkLogFormInput {
  date: string;
  description: string;
  hoursText: string;
  hourlyRateText: string;
  clientName: string;
}

export interface CreateWorkLogPayload {
  date: string;
  description: string;
  hoursWorked: number;
  hourlyRate: number;
  clientName: string | null;
  incomeSource: "self-employed";
}

/** Validates and builds the create work log request body, or null if required fields are invalid. */
export function buildCreateWorkLogRequest(
  input: CreateWorkLogFormInput,
): CreateWorkLogPayload | null {
  const hours = parseNonNegativeDecimal(input.hoursText);
  const rate = parseNonNegativeDecimal(input.hourlyRateText);
  const description = input.description.trim();
  if (!description || hours === null || rate === null) {
    return null;
  }
  return {
    date: input.date,
    description,
    hoursWorked: hours,
    hourlyRate: rate,
    clientName: input.clientName.trim() || null,
    incomeSource: "self-employed",
  };
}

export interface UpdateWorkLogFormInput {
  description: string;
  hoursText: string;
  hourlyRateText: string;
}

export interface UpdateWorkLogPayload {
  description: string;
  hoursWorked: number;
  hourlyRate: number;
}

/** Validates and builds the update work log request body, or null if required fields are invalid. */
export function buildUpdateWorkLogRequest(
  input: UpdateWorkLogFormInput,
): UpdateWorkLogPayload | null {
  const hours = parseNonNegativeDecimal(input.hoursText);
  const rate = parseNonNegativeDecimal(input.hourlyRateText);
  const description = input.description.trim();
  if (!description || hours === null || rate === null) {
    return null;
  }
  return {
    description,
    hoursWorked: hours,
    hourlyRate: rate,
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
}

export interface CreateInvoicePayload {
  workLogEntryIds: Array<string>;
  clientName: string;
  clientEmail: string | null;
  clientAddress: string | null;
  issueDate: string;
  vatRatePct: number | null;
  notes: string | null;
}

/** Validates and builds the create draft invoice request body, or null when incomplete or invalid. */
export function buildCreateInvoiceRequest(
  input: CreateInvoiceFormInput,
): CreateInvoicePayload | null {
  const clientName = input.clientName.trim();
  if (
    input.selectedEntryIds.length === 0 ||
    !clientName ||
    !isValidOptionalVatRateText(input.vatRateText)
  ) {
    return null;
  }
  return {
    workLogEntryIds: [...input.selectedEntryIds],
    clientName,
    clientEmail: input.clientEmail.trim() || null,
    clientAddress: input.clientAddress.trim() || null,
    issueDate: input.issueDate,
    vatRatePct: parseVatRatePct(input.vatRateText),
    notes: input.notes.trim() || null,
  };
}

export interface UpdateInvoiceFormInput {
  clientName: string;
  vatRateText: string;
  notes: string;
}

export interface UpdateInvoicePayload {
  clientName: string;
  vatRatePct: number | null;
  notes: string | null;
}

/** Validates and builds the update draft invoice request body, or null when invalid. */
export function buildUpdateInvoiceRequest(
  input: UpdateInvoiceFormInput,
): UpdateInvoicePayload | null {
  const clientName = input.clientName.trim();
  if (!clientName || !isValidOptionalVatRateText(input.vatRateText)) {
    return null;
  }
  return {
    clientName,
    vatRatePct: parseVatRatePct(input.vatRateText),
    notes: input.notes.trim() || null,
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

/** Builds the invoicing settings PATCH body with fallbacks ("INV-", 1, 30) on invalid inputs. */
export function buildUpdateInvoicingSettingsRequest(
  input: UpdateInvoicingSettingsFormInput,
): UpdateInvoicingSettingsPayload {
  const rate = parseNonNegativeDecimal(input.defaultHourlyRateText);
  const seq = Number.parseInt(input.nextInvoiceSequenceText, 10);
  const terms = Number.parseInt(input.defaultPaymentTermsDaysText, 10);
  return {
    defaultHourlyRate: rate,
    businessName: input.businessName.trim() || null,
    businessAddress: input.businessAddress.trim() || null,
    businessEmail: input.businessEmail.trim() || null,
    vatNumber: input.vatNumber.trim() || null,
    invoicePrefix: input.invoicePrefix.trim() || DEFAULT_INVOICE_PREFIX,
    nextInvoiceSequence: Number.isInteger(seq) && seq >= 1 ? seq : DEFAULT_NEXT_INVOICE_SEQUENCE,
    defaultPaymentTermsDays:
      Number.isInteger(terms) && terms >= 0 ? terms : DEFAULT_PAYMENT_TERMS_DAYS,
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

export interface InvoicePrintLineItem {
  id: string;
  date: string;
  description: string;
  hoursWorked: number;
  hoursFormatted: string;
  hourlyRate: number;
  amount: number;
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
  subtotal: number;
  showVat: boolean;
  vatRatePct: number | null;
  vatAmount: number;
  total: number;
  notes: string | null;
}

/** Builds the printable invoice view model with the business name fallback. */
export function buildInvoicePrintModel(
  invoice: InvoicingPageInvoice,
  settings: Pick<
    InvoicingPageSettings,
    "businessName" | "businessAddress" | "businessEmail" | "vatNumber"
  >,
): InvoicePrintModel {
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
    lines: invoice.entries.map((line) => ({
      id: line.id,
      date: line.date,
      description: line.description,
      hoursWorked: line.hoursWorked,
      hoursFormatted: line.hoursWorked.toFixed(2),
      hourlyRate: line.hourlyRate,
      amount: line.amount,
    })),
    subtotal: invoice.subtotal,
    showVat: invoice.vatRatePct != null,
    vatRatePct: invoice.vatRatePct ?? null,
    vatAmount: invoice.vatAmount,
    total: invoice.total,
    notes: invoice.notes || null,
  };
}

// ---------------------------------------------------------------------------
// Saved-half page selector
// ---------------------------------------------------------------------------

export interface InvoicingPageSavedInvoice<I extends InvoicingPageInvoice = InvoicingPageInvoice> {
  invoice: I;
  metaParts: Array<InvoiceMetaPart>;
  notes: InvoiceNotesDisplay;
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
  const nextInvoiceNumber = previewNextInvoiceNumber(settings);
  const workLogDefaults = defaultWorkLogFormValues(settings);
  const invoiceNumberById = new Map(invoices.map((inv) => [inv.id, inv.invoiceNumber]));
  const invoiceCards = invoices.map((invoice) => ({
    invoice,
    metaParts: invoiceMetaParts(invoice),
    notes: resolveInvoiceNotes(invoice.notes),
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

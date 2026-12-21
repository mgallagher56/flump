/**
 * Work log and invoicing copy (E12 S23 PRs B2, C and D), mirrored word for word from web's
 * `InvoicingWorkspace.tsx` and `CONFLICT_MESSAGE` (`apps/web/app/services/conflict.ts`).
 *
 * Pinned by `apps/web/app/features/invoicing/invoicingCopyParity.test.tsx`. Mobile-only strings
 * (loading, error heading, the Share as PDF button and its failure line, edit titles, confirm
 * dialogs, refusal, invalid and unconfirmed lines, the selection limit line, the empty Invoices
 * line, the share sheet line, and toasts) follow `docs/copy/COPY-GUIDE.md`: plain en-GB, sentence case, no em dashes or
 * exclamation marks.
 */

import { invoiceVatRateLabel } from "@flump/finance-engine/invoicing";
import { currencySymbol } from "@flump/format";

const countFormat = new Intl.NumberFormat("en-GB");

export const INVOICING_PAGE = {
  title: "Work log and invoicing",
  description: "Log self-employed hours, build numbered invoices, and track payments.",
  sectionsLabel: "Invoicing sections",
  /** Mobile only: spoken loading state. */
  loading: "Loading Work log and invoicing",
  /** Mobile only: error heading when reads fail. */
  loadErrorHeading: "We could not show Work log and invoicing",
} as const;

/** Home's "Log work" row, as web's `WORK_LOG_ROW_COPY` (`WorkLogRow.tsx`). */
export const WORK_LOG_ROW = {
  heading: "Work log and invoicing",
  line: "Log hours as you go, then invoice from them.",
  action: "Log work",
} as const;

export const INVOICING_SECTIONS = {
  workLog: "Work log",
  invoicesTitle: "Invoices",
  invoicesSubtitle: "Manage draft invoices, issue finalised bills, and record client payments.",
  settings: "Invoicing settings",
  settingsSubtitle:
    "Set your default hourly rate, business details, VAT number, and invoice numbering.",
} as const;

export const invoicesSectionLabel = (count: number) => `Invoices (${countFormat.format(count)})`;

export const INVOICING_STRIP = {
  unbilledHours: "Unbilled hours",
  unbilledAmount: "Unbilled amount",
  unbilledAmountCaption: "Ready to add to a draft invoice",
  outstandingInvoices: "Outstanding invoices",
} as const;

export const hoursText = (formattedHours: string) => `${formattedHours} hrs`;
export const unbilledEntriesCaption = (count: number) => `${count} unbilled entries`;
export const issuedCountCaption = (count: number) => `${count} issued`;
export const paidInTaxYearLabel = (taxYear: string) => `Paid in ${taxYear}`;
export const paidInTaxYearCaption = (subtotalFormatted: string, count: number) =>
  `${subtotalFormatted} before VAT across ${count} paid`;

export const WORK_LOG_FORM = {
  title: "Log billable work",
  subtitle: "Record self-employed hours and calculate the line amount at your hourly rate.",
  dateLabel: "Date worked",
  descriptionLabel: "Work description",
  descriptionHint: "Design review or development sprint",
  clientLabel: "Client name (optional)",
  clientHint: "Client company name",
  notesLabel: "Extra detail (optional)",
  notesHint: "For your own records. It only shows on an invoice if you choose Show extra detail.",
  hoursLabel: "Hours worked",
  get rateLabel() {
    return `Hourly rate (${currencySymbol()})`;
  },
  defaultRateNotSet: "Default rate: Not set.",
  incomeSource: "Income source: Self-employed",
  addSubmit: "Add work entry",
  saveEdit: "Save entry",
  cancel: "Cancel",
  notSet: "Not set",
  /** Web's `CONFLICT_MESSAGE`. */
  conflict:
    "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
  /** Mobile only: edit sheet heading. */
  editTitle: "Edit work entry",
  /**
   * Mobile only: the server definitely refused (409/400, never raw server text), or an edit or
   * delete was held back for want of If-Match; either way the lists were read again.
   */
  refused:
    "That change could not be saved. Nothing has changed. The latest details are now loaded.",
  /** Mobile only: the contract's request schema refused the payload; nothing sent or reloaded. */
  invalid: "That change could not be saved. Check the details and try again.",
  /**
   * Mobile only: the outcome is unknown (network, timeout, 5xx), so the write may have landed.
   * These never claim that nothing has changed.
   */
  addFailed: "We could not confirm that entry was added. Check the list before trying again.",
  saveFailed: "We could not confirm your changes were saved. Check the entry before trying again.",
  deleteFailed:
    "We could not confirm that work entry was deleted. Check the list before trying again.",
  /** Mobile only: confirmation toasts and concurrent-change notices. */
  addedToast: "Work entry added",
  savedToast: "Saved",
  deletedToast: "Work entry deleted",
  deletedElsewhere: "This work entry was deleted on another device.",
  lockedElsewhere: "This work entry is now locked on an invoice.",
  /** Mobile only: ConfirmDialog wording for deleting an unbilled work entry. */
  deleteConfirmMessage: "It will be removed from your work log. This cannot be undone.",
  deleteConfirmLabel: "Delete work entry",
} as const;

export const lineAmountLabel = (formattedAmount: string | null) =>
  `Line amount: ${formattedAmount ?? WORK_LOG_FORM.notSet}`;

export const defaultRateHint = (formattedRate: string | null) =>
  formattedRate !== null
    ? `Default rate: ${formattedRate} per hour.`
    : WORK_LOG_FORM.defaultRateNotSet;

export const deleteWorkLogTitle = (description: string) =>
  `Delete ${description.trim() || "this work entry"}?`;

export const WORK_LOG_LIST = {
  title: "Recorded work log entries",
  filterLabel: "Filter entries",
  searchLabel: "Search description or client",
  searchHint: "Filter by keyword",
  empty: "No work log entries match these filters.",
  billed: "Billed",
  unbilled: "Unbilled",
  lockedOnInvoice: "Locked on invoice",
  notSet: "Not set",
  /**
   * Mobile only: beside each unbilled row's checkbox. Web picks the entries inside its Create
   * invoice dialog; the phone still picks them in the list, then opens the draft invoice sheet.
   */
  select: "Select",
  dateHeading: "Date",
  clientHeading: "Client",
  hoursHeading: "Hours",
  rateHeading: "Hourly rate",
  amountHeading: "Amount",
} as const;

export const WORK_LOG_FILTER_OPTIONS = [
  { value: "all", label: "All entries" },
  { value: "unbilled", label: "Unbilled entries" },
  { value: "billed", label: "Billed entries" },
] as const;

export const showAllWorkLogEntries = (totalCount: number) =>
  `Show all ${totalCount} work log entries`;

/** Mobile only: the checkbox label for one unbilled row in the phone's list (see `select`). */
export const selectEntryLabel = (description: string) => `Select ${description} for draft invoice`;

/** The icon buttons on one unbilled row: web's accessible names. */
export const editEntryLabel = (description: string) => `Edit ${description}`;
export const deleteEntryLabel = (description: string) => `Delete ${description}`;

export const DRAFT_INVOICE_FORM = {
  /** Mobile only: the phone picks entries in the list above the sheet (web picks in its dialog). */
  subtitle: "Select unbilled work log entries above and enter the client details for this invoice.",
  clientNameLabel: "Client name",
  clientNameHint: "Client company name",
  clientEmailLabel: "Client email (optional)",
  clientEmailHint: "accounts@client.example",
  issueDateLabel: "Issue date",
  clientAddressLabel: "Client address (optional)",
  clientAddressHint: "Client's full address",
  vatRateLabel: "VAT rate (%)",
  vatRateHint: "Leave empty for no VAT.",
  notesLabel: "Payment notes (optional)",
  notesHint: "Payment terms and bank reference",
  subtotal: "Subtotal",
  vatNumber: "VAT number",
  total: "Total",
  notSet: "Not set",
  submit: "Create draft invoice",
  cancel: "Cancel",
  /** Mobile only: opens the draft invoice sheet with the selected entries. */
  open: "Enter client details",
  /** Mobile only: invalid issue date line. */
  issueDateInvalid: "Enter a valid issue date.",
  /** Mobile only: the selection emptied while the sheet was open (entries billed elsewhere). */
  noneSelected: "No unbilled entries are selected now. Close this and select entries again.",
  /** Mobile only: toast after a draft is created. */
  createdToast: "Draft invoice created",
  /** Mobile only: the create outcome is unknown, so it may have landed. */
  createFailed:
    "We could not confirm that draft invoice was created. Check your invoices before trying again.",
} as const;

export const createDraftInvoiceTitle = (nextInvoiceNumber: string) =>
  `Create invoice ${nextInvoiceNumber}`;
export const selectedEntriesLabel = (count: number, formattedHours: string) =>
  `${count} selected (${formattedHours} hrs)`;
/** "VAT (20%)": the engine's one VAT label, shared with web (`invoiceVatRateLabel`). */
export const vatRateLabel = (vatRatePct: number) => invoiceVatRateLabel(vatRatePct);
export const paymentTermsLabel = (days: number) => `Payment terms: ${days} days`;
/** The selection stopped at the contract's limit (the number comes from the engine). */
export const selectionFullLine = (max: number) =>
  `A draft invoice takes up to ${countFormat.format(max)} entries. Clear one to select another.`;

export const INVOICE_STATUS_LABELS = {
  draft: "Draft",
  issued: "Issued",
  paid: "Paid",
  void: "Void",
} as const;

export const INVOICE_CARD = {
  subtotal: "Subtotal",
  totalWithVat: "Total with VAT",
  total: "Total",
  noNotes: "No payment notes added.",
  editDraft: "Edit draft",
  issue: "Issue invoice",
  markPaid: "Mark as paid",
  void: "Void invoice",
  deleteDraft: "Delete draft",
  syncToTax: "Add to Self Assessment",
  syncHelper: "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
  synced: "Added to Self Assessment",
  viewSelfAssessment: "View in Self Assessment",
  /** Mobile only (S23 follow-ups ruling 3): the invoice as a PDF, handed to the share sheet. */
  sharePdf: "Share as PDF",
  /** Mobile only: the PDF could not be made or the share sheet could not open. */
  sharePdfFailed: "We could not prepare that PDF. Try again.",
} as const;

/**
 * The phone's PDF of one invoice (S23 follow-ups ruling 3): web's print sheet, word for word. The
 * status labels, the VAT row (`vatRateLabel`) and the business name fallback
 * (`DEFAULT_PRINT_BUSINESS_NAME`, from the engine) are shared with the rest of the screen.
 */
export const INVOICE_PDF = {
  vatNumber: "VAT number",
  invoice: "Invoice",
  status: "Status",
  issueDate: "Issue date",
  dueDate: "Due date",
  paidDate: "Paid date",
  rate: "Rate",
  amountDue: "Amount due",
  amountPaid: "Amount paid",
  billTo: "Bill to",
  date: "Date",
  description: "Description",
  hours: "Hours",
  amount: "Amount",
  subtotal: "Subtotal",
  totalDue: "Total due",
  totalPaid: "Total paid",
  paymentDetails: "Payment details",
  /** The choice before the PDF is made: each entry's extra detail under its description. */
  showExtraDetail: "Show extra detail",
  extraDetailHint: "Prints each entry's extra detail in small text under its description.",
} as const;

/** The rate shown once, when every line bills it: "£36.00 per hour" (pence, as on every invoice). */
export const ratePerHour = (formattedRate: string) => `${formattedRate} per hour`;
/** The subtotal with the invoice's hours: "Subtotal (15.25 hours)". */
export const subtotalWithHours = (formattedHours: string) => `Subtotal (${formattedHours} hours)`;

export const invoiceTitle = (invoiceNumber: string, clientName: string) =>
  `${invoiceNumber}: ${clientName}`;
export const issuedOn = (formattedDate: string) => `Issued ${formattedDate}`;
export const dueOn = (formattedDate: string) => `Due ${formattedDate}`;
export const taxYearOf = (taxYear: string) => `Tax year ${taxYear}`;
export const paidOn = (formattedDate: string) => `Paid ${formattedDate}`;
/** Web joins the meta line's parts with a middle dot. */
export const META_SEPARATOR = " · ";
export const invoiceHoursLabel = (lineCount: number) =>
  `Hours (${lineCount} ${lineCount === 1 ? "item" : "items"})`;
export const invoiceVatLabel = (vatRatePct: number | null, vatNumber: string | null) =>
  `${vatRatePct === null ? "VAT" : invoiceVatRateLabel(vatRatePct)}${vatNumber ? ` · ${vatNumber}` : ""}`;
export const invoiceNotesText = (notes: string) => `Notes: ${notes}`;

export const INVOICE_EDIT_FORM = {
  clientNameLabel: "Client name",
  vatRateLabel: "VAT rate (%)",
  vatRateHint: "Leave empty for no VAT.",
  notesLabel: "Notes",
  save: "Save draft changes",
  cancel: "Cancel",
} as const;

/** Mobile only: the edit sheet's heading. */
export const editInvoiceTitle = (invoiceNumber: string) => `Edit draft ${invoiceNumber}`;

/** Mobile only: invoice write outcomes, the empty line and the confirm dialogs (ruling 5). */
export const INVOICE_ACTIONS = {
  empty:
    "No invoices created yet. Select unbilled work entries in the Work log section to build a draft invoice.",
  savedToast: "Saved",
  issuedToast: "Invoice issued",
  paidToast: "Invoice marked as paid",
  voidedToast: "Invoice voided",
  deletedToast: "Draft invoice deleted",
  syncedToast: "Added to Self Assessment",
  restoredToast: "Invoice restored to draft",
  saveFailed:
    "We could not confirm your changes to this draft were saved. Check the invoice before trying again.",
  issueFailed:
    "We could not confirm that invoice was issued. Check your invoices before trying again.",
  markPaidFailed:
    "We could not confirm that invoice was marked as paid. Check your invoices before trying again.",
  voidFailed:
    "We could not confirm that invoice was voided. Check your invoices before trying again.",
  deleteFailed:
    "We could not confirm that draft was deleted. Check your invoices before trying again.",
  syncFailed:
    "We could not confirm that invoice was added to Self Assessment. Check your invoices before trying again.",
  restoreFailed:
    "We could not confirm that invoice was restored to draft. Check your invoices before trying again.",
  deletedElsewhere: "This draft invoice was deleted on another device.",
  notDraftElsewhere: "This invoice is no longer a draft, so it cannot be edited.",
  voidConfirmMessage:
    "It stays in your list as void, and its work entries become unbilled again. You can restore it to draft unless one of those entries is deleted or put on another invoice.",
  voidConfirmLabel: "Void invoice",
  deleteConfirmMessage:
    "The draft is removed, and its work entries become unbilled again. This cannot be undone.",
  deleteConfirmLabel: "Delete draft",
} as const;

export const voidInvoiceTitle = (invoiceNumber: string) => `Void ${invoiceNumber}?`;
export const deleteDraftTitle = (invoiceNumber: string) => `Delete ${invoiceNumber}?`;
export const markPaidTitle = (invoiceNumber: string) => `Mark ${invoiceNumber} as paid?`;

/**
 * The "Mark as paid" sheet (S23 follow-ups ruling 2, 9 December 2026): web's dialog, word for
 * word. The field lines and the tax year line come from `@flump/finance-engine/invoicing`.
 */
export const MARK_PAID_FORM = {
  paidDateLabel: "Paid date",
  paidDateHint: "The date the money reached you.",
  message: "This cannot be undone, and the paid date cannot be changed afterwards.",
  confirm: "Mark as paid",
  cancel: "Cancel",
  addToSelfAssessmentLabel: "Add to Self Assessment",
  addToSelfAssessmentHint:
    "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
} as const;

/** The icon button beside an issued or void invoice's status: its accessible name. */
export const restoreToDraftLabel = (invoiceNumber: string) => `Restore ${invoiceNumber} to draft`;

/** The Invoicing settings section's form (S23 PR D): web's eight fields and its save button. */
export const INVOICING_SETTINGS_FORM = {
  get defaultHourlyRateLabel() {
    return `Default hourly rate (${currencySymbol()})`;
  },
  businessNameLabel: "Business name",
  businessEmailLabel: "Business email",
  businessAddressLabel: "Business address",
  vatNumberLabel: "VAT number (optional)",
  invoicePrefixLabel: "Invoice prefix",
  nextInvoiceSequenceLabel: "Next invoice number",
  defaultPaymentTermsDaysLabel: "Default payment terms (days)",
  save: "Save invoicing settings",
  /** Mobile only: toast after the settings save. */
  savedToast: "Invoicing settings saved",
  /** Mobile only: the save's outcome is unknown, so it may have landed. */
  saveFailed:
    "We could not confirm your invoicing settings were saved. Check them before trying again.",
} as const;

/** Web's line under the settings form, with the saved next invoice number. */
export const nextInvoiceFormatLine = (nextInvoiceNumber: string) =>
  `Next invoice will be formatted as ${nextInvoiceNumber}.`;

/** Both CSV exports (S23 PR D, ruling 4), handed to the share sheet. */
export const INVOICING_EXPORT = {
  workLogCsv: "Export work log CSV",
  invoicesCsv: "Export invoices CSV",
  /** Mobile only: the file could not be written or the share sheet could not open. */
  failed: "We could not prepare that file. Try again.",
} as const;

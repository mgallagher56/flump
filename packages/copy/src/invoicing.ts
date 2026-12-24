/**
 * The Work log and invoicing words (E12 S23), read by web's invoicing page (`InvoicingWorkspace`,
 * `MarkPaidDialog`, `InvoicePrintDialog`, `InvoicePrintSheet`) and the phone's Invoicing screen
 * and invoice PDF, so one edit here changes both. Words only one app shows say "Web." or "Phone."
 * on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no em dashes or exclamation marks.
 */

import { invoiceVatRateLabel } from "@flump/finance-engine/invoicing";
import { currencySymbol } from "@flump/format";
import { CONFLICT_MESSAGE } from "./conflict.js";

const countFormat = new Intl.NumberFormat("en-GB");

export const INVOICING_PAGE = {
  title: "Work log and invoicing",
  description:
    "Log self-employed hours and turn them into numbered invoices. You can track payments too.",
  sectionsLabel: "Invoicing sections",
  /** Phone. Spoken loading state. */
  loading: "Loading Work log and invoicing",
  /** Phone. Error heading when reads fail. */
  loadErrorHeading: "We could not show Work log and invoicing",
} as const;

/** Phone. Home's "Log work" row. */
export const WORK_LOG_ROW = {
  heading: "Work log and invoicing",
  line: "Log hours as you go, then invoice from them.",
  action: "Log work",
} as const;

export const INVOICING_SECTIONS = {
  workLog: "Work log",
  invoicesTitle: "Invoices",
  invoicesSubtitle: "Edit and issue your invoices here. Record a payment when a client pays.",
  settings: "Invoicing settings",
  /** Phone. The same section where the three names share one row. */
  settingsShort: "Settings",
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
export const unbilledEntriesCaption = (count: number) =>
  `${count} unbilled ${count === 1 ? "entry" : "entries"}`;
/** Under the unbilled amount: what is ready to bill, or the work already on drafts. */
export const unbilledAmountCaption = (draftAmount: string, draftCount: number) =>
  draftCount === 0
    ? INVOICING_STRIP.unbilledAmountCaption
    : `Plus ${draftAmount} on ${draftCount === 1 ? "1 draft invoice" : `${draftCount} draft invoices`}`;
export const issuedCountCaption = (count: number) => `${count} issued`;
export const paidInTaxYearLabel = (taxYear: string) => `Paid in ${taxYear}`;
export const paidInTaxYearCaption = (subtotalFormatted: string, count: number) =>
  `${subtotalFormatted} before VAT across ${count} paid`;

export const WORK_LOG_FORM = {
  title: "Log work",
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
  conflict: CONFLICT_MESSAGE,
  /** Phone. Edit sheet heading. */
  editTitle: "Edit work entry",
  /**
   * Phone. The server definitely refused (409/400, never raw server text), or an edit or
   * delete was held back for want of If-Match; either way the lists were read again.
   */
  refused:
    "That change could not be saved. Nothing has changed. The latest details are now loaded.",
  /** Phone. The contract's request schema refused the payload; nothing sent or reloaded. */
  invalid: "That change could not be saved. Check the details and try again.",
  /**
   * Phone, these three. The outcome is unknown (network, timeout, 5xx), so the write may have
   * landed. These never claim that nothing has changed.
   */
  addFailed: "We could not confirm that entry was added. Check the list before trying again.",
  saveFailed: "We could not confirm your changes were saved. Check the entry before trying again.",
  deleteFailed:
    "We could not confirm that work entry was deleted. Check the list before trying again.",
  /** Phone, these five. Confirmation toasts and concurrent-change notices. */
  addedToast: "Work entry added",
  savedToast: "Saved",
  deletedToast: "Work entry deleted",
  deletedElsewhere: "This work entry was deleted on another device.",
  lockedElsewhere: "This work entry is now locked on an invoice.",
  /** The confirmation for deleting an unbilled work entry. */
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
  title: "Work log",
  filterLabel: "Filter entries",
  searchLabel: "Search description or client",
  searchHint: "Filter by keyword",
  empty: "No work log entries match these filters.",
  nothingYet: "No work logged yet. Add your first billable entry with Log work.",
  billed: "Billed",
  unbilled: "Unbilled",
  lockedOnInvoice: "Locked on invoice",
  notSet: "Not set",
  allClients: "All clients",
  noClientSet: "No client set",
  dateRange: "Date worked",
  fromDate: "From date",
  toDate: "To date",
  /** Phone. Under From or To while its boxes are not a real date, so it does not narrow the list. */
  wholeDate: "Enter a real date to filter by it.",
  /** Under To when the range runs backwards (the list would show nothing). */
  reversedRange: "The to date must be on or after the from date.",
  descriptionHeading: "Description",
  dateHeading: "Date",
  clientHeading: "Client",
  hoursHeading: "Hours",
  rateHeading: "Hourly rate",
  amountHeading: "Amount",
  statusHeading: "Status",
  actionsHeading: "Actions",
} as const;

export const WORK_LOG_FILTER_OPTIONS = [
  { value: "all", label: "All entries" },
  { value: "unbilled", label: "Unbilled entries" },
  { value: "billed", label: "Billed entries" },
] as const;

export const showAllWorkLogEntries = (totalCount: number) =>
  `Show all ${totalCount} work log entries`;

/** The icon buttons on one unbilled row: their accessible names. */
export const editEntryLabel = (description: string) => `Edit ${description}`;
export const deleteEntryLabel = (description: string) => `Delete ${description}`;

export const DRAFT_INVOICE_FORM = {
  /** The button beside the work log that opens the form. */
  open: "Create invoice",
  description:
    "Choose the unbilled work to bill, then enter the client details. It is saved as a draft you can still change.",
  workToBill: "Work to bill",
  entriesLabel: "Unbilled work log entries",
  noneMatch: "No unbilled work log entries match these filters.",
  invoiceNumberLabel: "Invoice number (optional)",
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
  /** Phone. Invalid issue date line. */
  issueDateInvalid: "Enter a valid issue date.",
  /** "Create draft invoice" pressed with no entry ticked, by the list of entries. */
  pickEntry: "Select at least one work log entry.",
  /** Phone. Toast after a draft is created. */
  createdToast: "Draft invoice created",
  /** Phone. The create outcome is unknown, so it may have landed. */
  createFailed:
    "We could not confirm that draft invoice was created. Check your invoices before trying again.",
} as const;

export const createDraftInvoiceTitle = (invoiceNumber: string) => `Create invoice ${invoiceNumber}`;
export const ownInvoiceNumberHint = (nextInvoiceNumber: string) =>
  `Leave empty to use ${nextInvoiceNumber}. For a past invoice, enter the number it already has. The next number stays the same.`;
export const selectAllShownLabel = (count: number) => `Select all shown (${count})`;
export const selectedEntriesLabel = (count: number, formattedHours: string) =>
  `${count} selected (${formattedHours} hrs)`;
/** Phone. "VAT (20%)": the engine's one VAT label (`invoiceVatRateLabel`), which web calls. */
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
  hoursAndEntries: "Hours and entries",
  entriesNotKept: "Not kept for this void invoice",
  editDraft: "Edit draft",
  issue: "Issue invoice",
  markPaid: "Mark as paid",
  changePaidDate: "Change paid date",
  markUnpaid: "Mark as not paid",
  void: "Void invoice",
  deleteDraft: "Delete draft",
  syncToTax: "Add to Self Assessment",
  syncHelper: "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
  synced: "Added to Self Assessment",
  viewSelfAssessment: "View in Self Assessment",
  /** Web. Opens the print preview, and prints from it. */
  print: "Print / Save as PDF",
  /** Phone. Opens the preview, where it can be shared as a PDF. */
  preview: "Preview invoice",
  /** Phone (S23 follow-ups ruling 3). The invoice as a PDF, handed to the share sheet. */
  sharePdf: "Share as PDF",
  /** Phone. The PDF could not be made or the share sheet could not open. */
  sharePdfFailed: "We could not prepare that PDF. Try again.",
} as const;

/**
 * One printed invoice: web's print sheet and the phone's PDF (S23 follow-ups ruling 3). The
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
  total: "Total",
  paymentDetails: "Payment details",
  /** The choice before the PDF is made: each entry's extra detail under its description. */
  showExtraDetail: "Show extra detail",
  extraDetailHint: "Prints each entry's extra detail in small text under its description.",
  noExtraDetail: "None of the entries on this invoice has extra detail.",
  /** Web. Under the preview's title. */
  printDescription: "Check the invoice, then print it or save it as a PDF from the print dialog.",
  /** Phone. Under the preview's title. */
  shareDescription: "Check the invoice, then share it as a PDF.",
  close: "Close",
} as const;

/** The heading over an invoice's amount: a void invoice is neither due nor paid. */
export const invoiceAmountLabel = (status: keyof typeof INVOICE_STATUS_LABELS) =>
  ({
    draft: INVOICE_PDF.amountDue,
    issued: INVOICE_PDF.amountDue,
    paid: INVOICE_PDF.amountPaid,
    void: INVOICE_PDF.amount,
  })[status];
/** The last line of an invoice's totals, worded as its amount is. */
export const invoiceTotalLabel = (status: keyof typeof INVOICE_STATUS_LABELS) =>
  ({
    draft: INVOICE_PDF.totalDue,
    issued: INVOICE_PDF.totalDue,
    paid: INVOICE_PDF.totalPaid,
    void: INVOICE_PDF.total,
  })[status];

/** Web. The print preview's title. */
export const printInvoiceTitle = (invoiceNumber: string) => `Print invoice ${invoiceNumber}`;
/** Phone. The preview's title. */
export const previewInvoiceTitle = (invoiceNumber: string) => `Preview invoice ${invoiceNumber}`;

/** The rate shown once, when every line bills it: "£36.00 per hour" (pence, as on every invoice). */
export const ratePerHour = (formattedRate: string) => `${formattedRate} per hour`;
/** The subtotal with the invoice's hours: "Subtotal (15.25 hours)". */
export const subtotalWithHours = (formattedHours: string) => `Subtotal (${formattedHours} hours)`;

export const invoiceTitle = (invoiceNumber: string, clientName: string) =>
  `${invoiceNumber}: ${clientName}`;
/** A draft's: it has not been issued yet. */
export const issueDateOf = (formattedDate: string) => `Issue date ${formattedDate}`;
export const issuedOn = (formattedDate: string) => `Issued ${formattedDate}`;
export const dueOn = (formattedDate: string) => `Due ${formattedDate}`;
export const taxYearOf = (taxYear: string) => `Tax year ${taxYear}`;
export const paidOn = (formattedDate: string) => `Paid ${formattedDate}`;
/** Joins the meta line's parts. */
export const META_SEPARATOR = " · ";
export const invoiceHoursLabel = (lineCount: number) =>
  `Hours (${lineCount} ${lineCount === 1 ? "item" : "items"})`;
export const invoiceVatLabel = (vatRatePct: number | null, vatNumber: string | null) =>
  `${vatRatePct === null ? "VAT" : invoiceVatRateLabel(vatRatePct)}${vatNumber ? ` · ${vatNumber}` : ""}`;
export const invoiceNotesText = (notes: string) => `Notes: ${notes}`;

export const INVOICE_EDIT_FORM = {
  invoiceNumberLabel: "Invoice number",
  clientNameLabel: "Client name",
  vatRateLabel: "VAT rate (%)",
  vatRateHint: "Leave empty for no VAT.",
  notesLabel: "Notes",
  save: "Save draft changes",
  cancel: "Cancel",
} as const;

/** Phone. The edit sheet's heading. */
export const editInvoiceTitle = (invoiceNumber: string) => `Edit draft ${invoiceNumber}`;

/** Invoice write outcomes, the empty line and the confirm dialogs (ruling 5). Phone, unless marked. */
export const INVOICE_ACTIONS = {
  /** Web. */
  emptyOnWeb:
    "No invoices created yet. Use Create invoice in the Work log tab to bill your unbilled work.",
  /** Phone. */
  empty:
    "No invoices created yet. Use Create invoice in the Work log section to bill your unbilled work.",
  savedToast: "Saved",
  issuedToast: "Invoice issued",
  paidToast: "Invoice marked as paid",
  paidDateChangedToast: "Paid date changed",
  unpaidToast: "Invoice marked as not paid",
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
  changePaidDateFailed:
    "We could not confirm that paid date was changed. Check your invoices before trying again.",
  markUnpaidFailed:
    "We could not confirm that invoice was marked as not paid. Check your invoices before trying again.",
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
 * The "Mark as paid" dialog and sheet (S23 follow-ups ruling 2, 9 December 2026). The field lines and the tax year line come from `@flump/finance-engine/invoicing`.
 */
export const MARK_PAID_FORM = {
  paidDateLabel: "Paid date",
  paidDateHint: "The date the money reached you.",
  message: "You can change the paid date later, or mark the invoice as not paid.",
  confirm: "Mark as paid",
  cancel: "Cancel",
  addToSelfAssessmentLabel: "Add to Self Assessment",
  addToSelfAssessmentHint:
    "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
} as const;

export const changePaidDateTitle = (invoiceNumber: string) =>
  `Change the paid date of ${invoiceNumber}`;

export const CHANGE_PAID_DATE_FORM = {
  message: "The invoice stays paid. Only the date the money reached you changes.",
  sameDate: "That is already the paid date. Choose a different one.",
  confirm: "Change paid date",
} as const;

/** Where an invoice's Self Assessment income goes when its paid date changes. */
export const movedInSelfAssessment = (fromTaxYear: string, toTaxYear: string) =>
  fromTaxYear === toTaxYear
    ? `Its income stays in ${toTaxYear} in Self Assessment.`
    : `Its income in Self Assessment moves from ${fromTaxYear} to ${toTaxYear}.`;

/**
 * Warns that adding or moving an invoice into this tax year could count the same money twice. The
 * years are null when Self Assessment could not be read; the line is null when nothing is wrong.
 */
export function otherSelfEmployedIncomeLine(
  taxYear: string,
  otherIncomeTaxYears: ReadonlyArray<string> | null,
): string | null {
  if (otherIncomeTaxYears === null) {
    return `We could not check Self Assessment for other self-employed income in ${taxYear}. If it already includes this invoice, the same money would count twice.`;
  }
  return otherIncomeTaxYears.includes(taxYear)
    ? `Self Assessment already has other self-employed income in ${taxYear}. If that includes this invoice, the same money would count twice.`
    : null;
}

export const NOT_ADDED_TO_SELF_ASSESSMENT =
  "This invoice will not be added to Self Assessment unless you choose to add it below.";

export const markUnpaidTitle = (invoiceNumber: string) => `Mark ${invoiceNumber} as not paid?`;

export const MARK_UNPAID = {
  message: "It goes back to issued, and its paid date is removed.",
  confirm: "Mark as not paid",
  recordRemoved: "The income it added to Self Assessment is removed too.",
} as const;

export const markUnpaidRecordRemoved = (formattedAmount: string, formattedDate: string) =>
  `The ${formattedAmount} it added to Self Assessment, dated ${formattedDate}, is removed too.`;

/** The icon button beside an issued or void invoice's status: its accessible name. */
export const restoreToDraftLabel = (invoiceNumber: string) => `Restore ${invoiceNumber} to draft`;

/** The Invoicing settings form (S23 PR D): its eight fields and save button. */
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
  /** Phone. Toast after the settings save. */
  savedToast: "Invoicing settings saved",
  /** Phone. The save's outcome is unknown, so it may have landed. */
  saveFailed:
    "We could not confirm your invoicing settings were saved. Check them before trying again.",
} as const;

/** The line under the settings form, with the saved next invoice number. */
export const nextInvoiceFormatLine = (nextInvoiceNumber: string) =>
  `Next invoice will be formatted as ${nextInvoiceNumber}.`;

/** Both CSV exports (S23 PR D, ruling 4). */
export const INVOICING_EXPORT = {
  workLogCsv: "Export work log CSV",
  invoicesCsv: "Export invoices CSV",
  /** Phone. The file could not be written or the share sheet could not open. */
  failed: "We could not prepare that file. Try again.",
} as const;

/**
 * Work log and invoicing copy (E12 S23 PR B2), mirrored word for word from web's
 * `InvoicingWorkspace.tsx` and `CONFLICT_MESSAGE` (`apps/web/app/services/conflict.ts`).
 *
 * Pinned by `apps/web/app/features/invoicing/invoicingCopyParity.test.tsx`. Mobile-only strings
 * (loading, error heading, website link labels, edit title, confirm dialog, refusal, invalid and
 * unconfirmed lines, and toasts) follow `docs/copy/COPY-GUIDE.md`: plain en-GB, sentence case, no em dashes or
 * exclamation marks.
 */

const countFormat = new Intl.NumberFormat("en-GB");

export const INVOICING_PAGE = {
  title: "Work log and invoicing",
  description:
    "Log self-employed hours, build numbered invoices, and track payments by UK tax year.",
  sectionsLabel: "Invoicing sections",
  /** Mobile only: spoken loading state. */
  loading: "Loading Work log and invoicing",
  /** Mobile only: error heading when reads fail. */
  loadErrorHeading: "We could not show Work log and invoicing",
} as const;

export const INVOICING_SECTIONS = {
  workLog: "Work log",
  invoicesTitle: "Invoices",
  invoicesSubtitle: "Manage draft invoices, issue finalised bills, and record client payments.",
  settings: "Invoicing settings",
  settingsSubtitle:
    "Set your default hourly rate, business details, VAT number, and invoice numbering.",
  /** Mobile only: plain website link labels until PR C and PR D build these sections natively. */
  openInvoicesOnWebsite: "Open invoices on the website",
  openSettingsOnWebsite: "Open invoicing settings on the website",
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
  hoursLabel: "Hours worked",
  rateLabel: "Hourly rate (£)",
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
  /** Mobile only: invalid date line. */
  dateInvalid: "Enter a valid date worked.",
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
  empty: "No work log entries match this view. Add a billable entry above to get started.",
  billed: "Billed",
  unbilled: "Unbilled",
  lockedOnInvoice: "Locked on invoice",
  edit: "Edit",
  delete: "Delete",
  notSet: "Not set",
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

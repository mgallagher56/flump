import { etagFor } from "@flump/api-contract";
import type {
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  InvoiceDto,
  InvoicingSettingsDto,
  MarkInvoicePaidRequest,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  WorkLogEntryDto,
} from "@flump/api-contract";
import {
  createDraftInvoiceTitle,
  MARK_UNPAID,
  markUnpaidRecordRemoved,
  markUnpaidTitle,
  otherSelfEmployedIncomeLine,
  ownInvoiceNumberHint,
  defaultRateHint,
  deleteEntryLabel,
  deleteWorkLogTitle,
  DRAFT_INVOICE_FORM,
  dueOn,
  editEntryLabel,
  hoursText,
  INVOICE_ACTIONS,
  INVOICE_CARD,
  INVOICE_EDIT_FORM,
  INVOICE_STATUS_LABELS,
  invoiceHoursLabel,
  invoiceNotesText,
  invoiceTitle,
  invoiceVatLabel,
  INVOICING_EXPORT,
  INVOICING_PAGE,
  INVOICING_SECTIONS,
  INVOICING_SETTINGS_FORM,
  INVOICING_STRIP,
  issueDateOf,
  issuedCountCaption,
  issuedOn,
  lineAmountLabel,
  META_SEPARATOR,
  nextInvoiceFormatLine,
  invoicesSectionLabel,
  paidInTaxYearCaption,
  paidInTaxYearLabel,
  paidOn,
  paymentTermsLabel,
  restoreToDraftLabel,
  ratePerHour,
  selectAllShownLabel,
  selectedEntriesLabel,
  selectionFullLine,
  showAllWorkLogEntries,
  taxYearOf,
  unbilledAmountCaption,
  unbilledEntriesCaption,
  WORK_LOG_FILTER_OPTIONS,
  WORK_LOG_FORM,
  WORK_LOG_LIST,
} from "@flump/copy/invoicing";
import { LATE_PART } from "@flump/copy/latePart";
import { selectPaidInvoiceBars } from "@flump/finance-engine/bar-history";
import {
  buildCreateInvoiceRequest,
  buildCreateWorkLogRequest,
  buildInvoicesCsvExport,
  buildUpdateInvoiceRequest,
  buildUpdateInvoicingSettingsRequest,
  buildUpdateWorkLogRequest,
  buildWorkLogsCsvExport,
  defaultWorkLogFormValues,
  filterWorkLogEntries,
  formatWorkLogHours,
  getUkTaxYearForDate,
  hasFieldErrors,
  invoiceVatRateLabel,
  invoicingMoneyFractionDigits,
  isWorkLogEntryLocked,
  isWorkLogSelectionFull,
  listClientsToBill,
  listWorkLogClients,
  MAX_INVOICE_ENTRIES,
  pickInvoiceClient,
  previewDraftInvoiceTotals,
  previewWorkLogAmount,
  selectInvoicingPage,
  selectUnbilledWorkLogEntries,
  shouldShowDraftVatRow,
  splitWorkLogEntries,
  startInvoiceClient,
  toggleAllShownWorkLogSelection,
  toggleWorkLogSelection,
  validateInvoiceFields,
  validateInvoicingSettingsFields,
  validateWorkLogFields,
  voidedLinesMissing,
  WORK_LOG_ALL_CLIENTS,
  WORK_LOG_BILLED_FILTERS,
  WORK_LOG_NO_CLIENT,
  workLogClientFilterValue,
  workLogShownSelection,
} from "@flump/finance-engine/invoicing";
import type {
  InvoiceFieldErrors,
  InvoiceMetaPart,
  InvoicingSettingsFieldErrors,
  WorkLogBilledFilter,
  WorkLogClientChoices,
  WorkLogFieldErrors,
} from "@flump/finance-engine/invoicing";
import type { InvoicesInSelfAssessment } from "@flump/finance-engine/self-assessment";
import { Pencil, Plus, RotateCcw, Trash2 } from "@flump/icons/web";
import {
  Button,
  Checkbox,
  CollapsibleDrawer,
  ConfirmDialog,
  controlProps,
  DatePicker,
  Dialog,
  FormActions,
  formatDate,
  formatMoney,
  FormField,
  Icon,
  IconButton,
  InlineAlert,
  KpiCard,
  KpiStrip,
  PageBody,
  PageHeader,
  Select,
  Table,
  Tabs,
  TBody,
  Td,
  TextInput,
  Th,
  THead,
  Tr,
  VisuallyHidden,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useMemo, useRef, useState } from "react";
import type { FC, FormEvent, ReactNode } from "react";
import { LazyHistoryBars } from "~/components/charts/LazyHistoryBars/LazyHistoryBars";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import type { PlusPromptKind } from "~/features/plus/plusCopy";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { useAlertInView } from "~/hooks/useAlertInView";
import { useLateComponent } from "~/hooks/useLateComponent";
import { downloadCsv } from "~/utils/downloadCsv";
import { oneOf } from "~/utils/optionValue";
import {
  fetchedInvoicePrintDialog,
  fetchInvoicePrintDialog,
} from "../InvoicePrintDialog/invoicePrintDialogFile";
import { MarkPaidDialog } from "../MarkPaidDialog/MarkPaidDialog";
import { WorkTimerCard } from "../WorkTimerCard/WorkTimerCard";
import type { WorkTimerCardProps } from "../WorkTimerCard/WorkTimerCard";
import {
  actionRow,
  buttonGroup,
  dateRangeFieldset,
  emptyBox,
  entryClientText,
  entryEditField,
  entryEditForm,
  entryNotesText,
  entryRateText,
  entryText,
  fieldError,
  fieldHelper,
  fieldLabel,
  filterBar,
  formGrid,
  fullRowField,
  invoiceCard,
  invoiceCardList,
  footerFigure,
  footerNote,
  pickerAmount,
  pickerCount,
  pickerHeader,
  pickerList,
  pickerMeta,
  pickerPanel,
  pickerSection,
  lockedNote,
  figuresInText,
  numericValue,
  sectionCard,
  sectionHeaderRow,
  rowButtons,
  sectionActions,
  sectionSubtitle,
  sectionTitle,
  statusGroup,
  statusPill,
  dialogForm,
  textAreaStyle,
  totalsGrid,
  totalsPanel,
  totalsRow,
  wideField,
  workLogTable,
  workspaceStack,
} from "./InvoicingWorkspace.styles";

export interface InvoicingWorkspaceProps {
  settings: InvoicingSettingsDto;
  settingsEtag: string | null;
  workLogs: ReadonlyArray<WorkLogEntryDto>;
  invoices: ReadonlyArray<InvoiceDto>;
  /** Today in Europe/London, "YYYY-MM-DD": the default work, issue and paid date. */
  todayIso: string;
  initialTab?: "work-log" | "invoices" | "settings";
  /**
   * Opened from Home's "Log work" (`/app/invoicing#log-work`): the Work log tab, with the add
   * form's description focused so typing can start at once.
   */
  startLogging?: boolean;
  isSubmitting?: boolean;
  onCreateWorkLog?: (payload: CreateWorkLogEntryRequest) => void;
  onUpdateWorkLog?: (id: string, payload: UpdateWorkLogEntryRequest, ifMatch: string) => void;
  onDeleteWorkLog?: (id: string) => void;
  onCreateInvoice?: (payload: CreateInvoiceRequest) => void;
  onUpdateInvoice?: (id: string, payload: UpdateInvoiceRequest, ifMatch: string) => void;
  onDeleteInvoice?: (id: string) => void;
  onIssueInvoice?: (id: string, ifMatch: string) => void;
  onMarkInvoicePaid?: (id: string, payload: MarkInvoicePaidRequest, ifMatch: string) => void;
  /** Moves a paid invoice's date, and its Self Assessment income with it. */
  onChangeInvoicePaidDate?: (
    id: string,
    payload: ChangeInvoicePaidDateRequest,
    ifMatch: string,
  ) => void;
  /** Puts a paid invoice back to issued and removes its Self Assessment income. */
  onMarkInvoiceUnpaid?: (id: string, ifMatch: string) => void;
  onVoidInvoice?: (id: string, ifMatch: string) => void;
  /** Puts an issued or void invoice back to draft (a void one takes its work entries back). */
  onRestoreInvoice?: (id: string, ifMatch: string) => void;
  onSyncInvoiceToTax?: (id: string, ifMatch: string) => void;
  onUpdateSettings?: (payload: UpdateInvoicingSettingsRequest, ifMatch: string | null) => void;
  /** The clock the "Mark as paid" dialog reads today in London from as it opens. */
  now?: () => Date;
  /** Plain en-GB action error (412 conflict or 409/400 refusal) shown above the tabs. */
  actionError?: string | null;
  /**
   * Set when issuing was refused because the month's free invoices are used up (Flump Plus): a
   * note with a link to the Plus page, never an error. The invoice stays a draft.
   */
  plusPrompt?: PlusPromptKind | null;
  /** One quiet notice at the end of the page, such as the Making Tax Digital notice (E28). */
  notice?: ReactNode;
  /**
   * False outside the UK: no UK tax year on the figures, the invoices and "Mark as paid". Defaults
   * to the UK.
   */
  ukRules?: boolean;
  /**
   * False while Self Assessment is closed to the person (its rollout flag, or their country): no
   * invoice is added to it and nothing links to it.
   */
  selfAssessmentOn?: boolean;
  /**
   * What Self Assessment already holds, for the warnings against counting income twice; null when it
   * could not be read.
   */
  invoicesInSelfAssessment: InvoicesInSelfAssessment | null;
  /** The work timer above the work log entries; left out, no timer shows. */
  workTimer?: Pick<WorkTimerCardProps, "timer" | "savedLine" | "onStart" | "onStop" | "onDiscard">;
}

const STATUS_LABELS: Record<InvoiceDto["status"], string> = INVOICE_STATUS_LABELS;

function formatDisplayDate(iso: string): string {
  return formatDate(iso, { placeholder: iso });
}

function formatMetaPart(part: InvoiceMetaPart): string {
  switch (part.kind) {
    case "issue-date":
      return issueDateOf(formatDisplayDate(part.date));
    case "issued":
      return issuedOn(formatDisplayDate(part.date));
    case "due":
      return dueOn(formatDisplayDate(part.date));
    case "tax-year":
      return taxYearOf(part.taxYear);
    case "paid":
      return paidOn(formatDisplayDate(part.date));
  }
}

function money(value: number): string {
  return formatMoney(value, {
    fractionDigits: invoicingMoneyFractionDigits(value),
  }).text;
}

interface DateRangeFieldsProps {
  idPrefix: string;
  from: string;
  onFrom: (next: string) => void;
  to: string;
  onTo: (next: string) => void;
}

/** The client filter, as on the list and in Create invoice: every client, each one, or none. */
const ClientFilterField: FC<{
  id: string;
  value: string;
  choices: WorkLogClientChoices;
  onChange: (next: string) => void;
}> = ({ id, value, choices, onChange }) => (
  <FormField id={id} label={WORK_LOG_LIST.clientHeading}>
    {(field) => (
      <Select
        id={field.id}
        data-testid={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value={WORK_LOG_ALL_CLIENTS}>{WORK_LOG_LIST.allClients}</option>
        {choices.clients.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
        {choices.hasNoClient ? (
          <option value={WORK_LOG_NO_CLIENT}>{WORK_LOG_LIST.noClientSet}</option>
        ) : null}
      </Select>
    )}
  </FormField>
);

/**
 * The date worked range, from and to, both kept; an empty one is open. A range that runs
 * backwards says so under To rather than leaving an empty list unexplained.
 */
const DateRangeFields: FC<DateRangeFieldsProps> = ({ idPrefix, from, onFrom, to, onTo }) => {
  // ISO dates compare as text.
  const reversed = from !== "" && to !== "" && from > to;
  // The legend names the group for assistive technology; each field says "date" in its own
  // label, so the pair lines up with the filters beside it under one label style.
  return (
    <fieldset className={dateRangeFieldset()}>
      <legend>
        <VisuallyHidden>{WORK_LOG_LIST.dateRange}</VisuallyHidden>
      </legend>
      <FormField id={`${idPrefix}-from`} label={WORK_LOG_LIST.fromDate}>
        {(field) => <DatePicker {...controlProps(field)} value={from} onValueChange={onFrom} />}
      </FormField>
      <FormField
        id={`${idPrefix}-to`}
        label={WORK_LOG_LIST.toDate}
        error={reversed ? WORK_LOG_LIST.reversedRange : undefined}
      >
        {(field) => <DatePicker {...controlProps(field)} value={to} onValueChange={onTo} />}
      </FormField>
    </fieldset>
  );
};

export const InvoicingWorkspace: FC<InvoicingWorkspaceProps> = ({
  settings,
  settingsEtag,
  workLogs,
  invoices,
  todayIso,
  initialTab = "work-log",
  startLogging = false,
  isSubmitting = false,
  onCreateWorkLog,
  onUpdateWorkLog,
  onDeleteWorkLog,
  onCreateInvoice,
  onUpdateInvoice,
  onDeleteInvoice,
  onIssueInvoice,
  onMarkInvoicePaid,
  onChangeInvoicePaidDate,
  onMarkInvoiceUnpaid,
  onVoidInvoice,
  onRestoreInvoice,
  onSyncInvoiceToTax,
  onUpdateSettings,
  now = () => new Date(),
  actionError,
  plusPrompt = null,
  notice,
  ukRules = true,
  selfAssessmentOn = true,
  invoicesInSelfAssessment,
  workTimer,
}) => {
  const savedPage = useMemo(
    () => selectInvoicingPage(settings, workLogs, invoices, todayIso),
    [settings, workLogs, invoices, todayIso],
  );
  const [activeTab, setActiveTab] = useState<string>(startLogging ? "work-log" : initialTab);
  // Home's "Log work" opens the Log work dialog at once.
  const [logWorkOpen, setLogWorkOpen] = useState(startLogging);
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  // The Log work dialog starts in the description, so typing can begin at once.
  const workDescriptionRef = useRef<HTMLInputElement>(null);
  /**
   * A Log work add sent and not yet settled: "sent" until the route's request starts, "running"
   * while it runs. The dialog stays open until it settles with no action error, so a refusal
   * shows in the dialog and the typed words stay.
   */
  const [logWorkSend, setLogWorkSend] = useState<"idle" | "sent" | "running">("idle");
  // The refusal from the last add, shown in the dialog until the next send or close.
  const [logWorkError, setLogWorkError] = useState<string | null>(null);
  const [printingInvoiceId, setPrintingInvoiceId] = useState<string | null>(null);
  const [printAskedId, setPrintAskedId] = useState<string | null>(null);
  const [printFailed, setPrintFailed] = useState(false);
  const {
    Late: PrintDialog,
    open: openLatePrint,
    isSlow: isPrintSlow,
  } = useLateComponent(fetchedInvoicePrintDialog, fetchInvoicePrintDialog);

  // Work log add form state
  const initialWorkLogDefaults = defaultWorkLogFormValues(settings);
  // The timer can add time to any entry not on an invoice, newest first.
  const timerEntries = useMemo(
    () =>
      workLogs
        .filter((entry) => entry.invoiceId === null)
        .toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [workLogs],
  );
  const [entryDate, setEntryDate] = useState<string>(todayIso);
  const [entryDescription, setEntryDescription] = useState<string>("");
  const [entryHours, setEntryHours] = useState<string>(initialWorkLogDefaults.hoursText);
  const [entryRate, setEntryRate] = useState<string>(initialWorkLogDefaults.hourlyRateText);
  const [entryClientName, setEntryClientName] = useState<string>("");
  const [entryNotes, setEntryNotes] = useState<string>("");
  const [addWorkLogErrors, setAddWorkLogErrors] = useState<WorkLogFieldErrors>({});

  // Work log edit state
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState<string>("");
  const [editHours, setEditHours] = useState<string>("");
  const [editRate, setEditRate] = useState<string>("");
  const [editNotes, setEditNotes] = useState<string>("");
  const [editWorkLogErrors, setEditWorkLogErrors] = useState<WorkLogFieldErrors>({});

  // Work log filters & multi-select
  const [billedFilter, setBilledFilter] = useState<WorkLogBilledFilter>("all");
  const [searchText, setSearchText] = useState<string>("");
  const [clientFilter, setClientFilter] = useState<string>(WORK_LOG_ALL_CLIENTS);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  // The Create invoice dialog's own narrowing, started from the list's as it opens.
  const [pickClient, setPickClient] = useState<string>(WORK_LOG_ALL_CLIENTS);
  const [pickFrom, setPickFrom] = useState<string>("");
  const [pickTo, setPickTo] = useState<string>("");
  const [selectedEntryIds, setSelectedEntryIds] = useState<Array<string>>([]);
  // The invoice's client name was filled from the dialog's client filter, not typed.
  const [clientNameAutoFilled, setClientNameAutoFilled] = useState(false);
  // The work entry the delete confirm asks about.
  const [deleteEntryTarget, setDeleteEntryTarget] = useState<WorkLogEntryDto | null>(null);

  // New draft invoice builder state (never defaults or suggests a VAT rate)
  const [newInvoiceNumber, setNewInvoiceNumber] = useState<string>("");
  const [newClientName, setNewClientName] = useState<string>("");
  const [newClientEmail, setNewClientEmail] = useState<string>("");
  const [newClientAddress, setNewClientAddress] = useState<string>("");
  const [newIssueDate, setNewIssueDate] = useState<string>(todayIso);
  // The invoice the "Mark as paid" dialog asks about; kept while the dialog closes.
  const [markPaidTarget, setMarkPaidTarget] = useState<InvoiceDto | null>(null);
  const [markPaidOpen, setMarkPaidOpen] = useState(false);
  const [markUnpaidTarget, setMarkUnpaidTarget] = useState<InvoiceDto | null>(null);
  const [markUnpaidOpen, setMarkUnpaidOpen] = useState(false);
  // Today in London, read as the dialog opens (not at page load): a page left open past midnight
  // still offers the new day. The dialog's default and latest paid date.
  const [markPaidToday, setMarkPaidToday] = useState<string>(todayIso);
  const [newVatRateText, setNewVatRateText] = useState<string>("");
  const [newNotes, setNewNotes] = useState<string>("");
  const pickEntryAlert = useAlertInView("invoice-pick-error");
  const [createInvoiceErrors, setCreateInvoiceErrors] = useState<InvoiceFieldErrors>({});

  // Draft invoice edit state
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editInvoiceNumber, setEditInvoiceNumber] = useState<string>("");
  const [editInvoiceClientName, setEditInvoiceClientName] = useState<string>("");
  const [editInvoiceVatRateText, setEditInvoiceVatRateText] = useState<string>("");
  const [editInvoiceNotes, setEditInvoiceNotes] = useState<string>("");
  const [editInvoiceErrors, setEditInvoiceErrors] = useState<InvoiceFieldErrors>({});

  // Settings form state
  const [settingsErrors, setSettingsErrors] = useState<InvoicingSettingsFieldErrors>({});
  const [settingsRateText, setSettingsRateText] = useState<string>(
    settings.defaultHourlyRate !== null ? String(settings.defaultHourlyRate) : "",
  );
  const [settingsBusinessName, setSettingsBusinessName] = useState<string>(
    settings.businessName ?? "",
  );
  const [settingsBusinessAddress, setSettingsBusinessAddress] = useState<string>(
    settings.businessAddress ?? "",
  );
  const [settingsBusinessEmail, setSettingsBusinessEmail] = useState<string>(
    settings.businessEmail ?? "",
  );
  const [settingsVatNumber, setSettingsVatNumber] = useState<string>(settings.vatNumber ?? "");
  const [settingsPrefix, setSettingsPrefix] = useState<string>(settings.invoicePrefix);
  const [settingsSequenceText, setSettingsSequenceText] = useState<string>(
    String(settings.nextInvoiceSequence),
  );
  const [settingsTermsText, setSettingsTermsText] = useState<string>(
    String(settings.defaultPaymentTermsDays),
  );

  const liveEntryAmount = useMemo(
    () => previewWorkLogAmount(entryHours, entryRate),
    [entryHours, entryRate],
  );

  const clientChoices = useMemo(() => listWorkLogClients(workLogs), [workLogs]);
  // A client whose entries have all gone leaves the choices: its filter falls back to all clients.
  const listClient = workLogClientFilterValue(clientFilter, clientChoices);

  const filteredWorkLogs = useMemo(
    () =>
      filterWorkLogEntries(workLogs, billedFilter, searchText, {
        client: listClient,
        fromDate,
        toDate,
      }),
    [workLogs, billedFilter, searchText, listClient, fromDate, toDate],
  );

  // The Create invoice dialog offers only clients with unbilled work.
  const pickClientChoices = useMemo(() => listClientsToBill(workLogs), [workLogs]);
  const effectivePickClient = workLogClientFilterValue(pickClient, pickClientChoices);

  const pickerEntries = useMemo(
    () =>
      filterWorkLogEntries(workLogs, "unbilled", "", {
        client: effectivePickClient,
        fromDate: pickFrom,
        toDate: pickTo,
      }),
    [workLogs, effectivePickClient, pickFrom, pickTo],
  );
  const pickerIds = useMemo(() => pickerEntries.map((entry) => entry.id), [pickerEntries]);

  const workLogSplit = useMemo(() => splitWorkLogEntries(filteredWorkLogs), [filteredWorkLogs]);

  // The invoice bills only what the dialog shows: entries picked and then narrowed out of view,
  // or billed or deleted elsewhere, drop out of the count, the limit and the request.
  const selectedUnbilledEntries = useMemo(
    () => selectUnbilledWorkLogEntries(pickerEntries, selectedEntryIds),
    [pickerEntries, selectedEntryIds],
  );
  const liveSelectedIds = useMemo(
    () => selectedUnbilledEntries.map((entry) => entry.id),
    [selectedUnbilledEntries],
  );
  const selectionFull = isWorkLogSelectionFull(liveSelectedIds.length);
  const shownSelection = workLogShownSelection(liveSelectedIds, pickerIds);

  const draftPreviewTotals = useMemo(
    () => previewDraftInvoiceTotals(selectedUnbilledEntries, newVatRateText),
    [selectedUnbilledEntries, newVatRateText],
  );

  const nextInvoiceNumberPreview = savedPage.nextInvoiceNumber;

  // The invoice in the print preview; gone (and the preview closed) if it leaves the list.
  const printingInvoice = printingInvoiceId
    ? (invoices.find((inv) => inv.id === printingInvoiceId) ?? null)
    : null;

  const handleExportWorkLogsCsv = () => {
    const { fileName, content } = buildWorkLogsCsvExport(
      filteredWorkLogs,
      savedPage.invoiceNumberById,
      todayIso,
    );
    downloadCsv(fileName, content);
  };

  const handleExportInvoicesCsv = () => {
    const { fileName, content } = buildInvoicesCsvExport(invoices, todayIso);
    downloadCsv(fileName, content);
  };

  const otherIncomeTaxYears = invoicesInSelfAssessment?.otherIncomeTaxYears ?? null;
  const taxRecordOf = (invoice: InvoiceDto) =>
    invoicesInSelfAssessment?.invoiceRecords.find((record) => record.id === invoice.taxRecordId);
  const unpaidRecord = markUnpaidTarget ? taxRecordOf(markUnpaidTarget) : undefined;

  /** Asks for the paid date: of an issued invoice being marked paid, or a paid one being moved. */
  const handleOpenPaidDate = (invoice: InvoiceDto) => {
    setMarkPaidTarget(invoice);
    setMarkPaidToday(londonDate(now()));
    setMarkPaidOpen(true);
  };

  const handleOpenPrintView = (invoiceId: string) => {
    setPrintAskedId(invoiceId);
    setPrintFailed(false);
    openLatePrint(
      () => setPrintingInvoiceId(invoiceId),
      () => setPrintFailed(true),
    );
  };

  // The engine stops the selection at the contract's limit; a ticked entry can still be cleared.
  const handleToggleSelectEntry = (entryId: string) => {
    setSelectedEntryIds(toggleWorkLogSelection(liveSelectedIds, entryId));
  };

  /**
   * Sets the dialog's client filter. One client's work is ticked as it is chosen, as an invoice is
   * for one client. While the client name was filled from the filter (or is still empty), the name
   * follows it; a name the person typed is never overwritten.
   */
  const handlePickClient = (next: string, range = { fromDate: pickFrom, toDate: pickTo }) => {
    setPickClient(next);
    const { clientName, workIds } = pickInvoiceClient(workLogs, { client: next, ...range });
    if (workIds !== null) {
      setSelectedEntryIds(workIds);
    }
    if (!clientNameAutoFilled && newClientName.trim() !== "") {
      return;
    }
    setNewClientName(clientName);
    setClientNameAutoFilled(clientName !== "");
  };

  /**
   * Opens Create invoice narrowed as the list is. With no client chosen there, it starts on the
   * client of the newest work still to bill.
   */
  const handleOpenCreateInvoice = () => {
    const range = { fromDate, toDate };
    handlePickClient(startInvoiceClient(workLogs, { client: listClient, ...range }), range);
    setPickFrom(fromDate);
    setPickTo(toDate);
    setCreateInvoiceErrors({});
    setCreateInvoiceOpen(true);
  };

  /** Cancel, Escape or a submit: the next opening starts with nothing picked and no narrowing. */
  const handleCloseCreateInvoice = () => {
    setCreateInvoiceOpen(false);
    setSelectedEntryIds([]);
    pickEntryAlert.reset();
    setPickClient(WORK_LOG_ALL_CLIENTS);
    setPickFrom("");
    setPickTo("");
    // Everything typed goes too: the next opening may start on another client's work.
    setNewInvoiceNumber("");
    setNewClientName("");
    setClientNameAutoFilled(false);
    setNewClientEmail("");
    setNewClientAddress("");
    setNewIssueDate(todayIso);
    setNewVatRateText("");
    setNewNotes("");
  };

  // The Log work add settles: closed and cleared once the request has run with no action error,
  // kept open with the error otherwise. Read as the props arrive (no effect, no extra paint).
  if (logWorkSend === "sent" && isSubmitting) {
    setLogWorkSend("running");
  } else if (logWorkSend === "running" && !isSubmitting) {
    setLogWorkSend("idle");
    if (actionError) {
      setLogWorkError(actionError);
    } else {
      setEntryDescription("");
      setEntryNotes("");
      setLogWorkOpen(false);
    }
  }

  const handleLogWorkOpenChange = (next: boolean) => {
    setLogWorkOpen(next);
    setLogWorkError(null);
    if (!next) {
      setAddWorkLogErrors({});
      // A closed dialog stops waiting: a save still running must not close or clear a later one.
      setLogWorkSend("idle");
    }
  };

  const handleAddWorkLogSubmit = (event: FormEvent) => {
    event.preventDefault();
    const form = {
      date: entryDate,
      description: entryDescription,
      hoursText: entryHours,
      hourlyRateText: entryRate,
      clientName: entryClientName,
      notes: entryNotes,
    };
    const errors = validateWorkLogFields(form);
    if (hasFieldErrors(errors)) {
      setAddWorkLogErrors(errors);
      return;
    }
    const payload = buildCreateWorkLogRequest(form);
    if (!payload) {
      return;
    }
    setAddWorkLogErrors({});
    setLogWorkError(null);
    setLogWorkSend("sent");
    onCreateWorkLog?.(payload);
  };

  const handleStartEditWorkLog = (entry: WorkLogEntryDto) => {
    setEditingEntryId(entry.id);
    setEditDescription(entry.description);
    setEditHours(String(entry.hoursWorked));
    setEditRate(String(entry.hourlyRate));
    setEditNotes(entry.notes ?? "");
    setEditWorkLogErrors({});
  };

  const handleSaveEditWorkLog = (entry: WorkLogEntryDto) => {
    const form = {
      description: editDescription,
      hoursText: editHours,
      hourlyRateText: editRate,
      notes: editNotes,
    };
    const errors = validateWorkLogFields(form);
    if (hasFieldErrors(errors)) {
      setEditWorkLogErrors(errors);
      return;
    }
    const payload = buildUpdateWorkLogRequest(form);
    if (!payload) {
      return;
    }
    setEditWorkLogErrors({});
    onUpdateWorkLog?.(entry.id, payload, etagFor(entry.updatedAt));
    setEditingEntryId(null);
  };

  const handleCreateInvoiceSubmit = (event: FormEvent) => {
    event.preventDefault();
    // The button stays on, as in every pop-up (RC-12): with no entry ticked, pressing it says so.
    if (isSubmitting) {
      return;
    }
    if (selectedUnbilledEntries.length === 0) {
      pickEntryAlert.show();
      return;
    }
    const form = {
      selectedEntryIds: selectedUnbilledEntries.map((entry) => entry.id),
      invoiceNumber: newInvoiceNumber.trim() || undefined,
      takenInvoiceNumbers: invoices.map((invoice) => invoice.invoiceNumber),
      clientName: newClientName,
      clientEmail: newClientEmail,
      clientAddress: newClientAddress,
      issueDate: newIssueDate,
      vatRateText: newVatRateText,
      notes: newNotes,
    };
    const errors = validateInvoiceFields(form);
    if (hasFieldErrors(errors)) {
      setCreateInvoiceErrors(errors);
      return;
    }
    const payload = buildCreateInvoiceRequest(form);
    if (!payload) {
      return;
    }
    setCreateInvoiceErrors({});
    onCreateInvoice?.(payload);
    handleCloseCreateInvoice();
    setActiveTab("invoices");
  };

  const handleStartEditInvoice = (invoice: InvoiceDto) => {
    setEditingInvoiceId(invoice.id);
    setEditInvoiceNumber(invoice.invoiceNumber);
    setEditInvoiceClientName(invoice.clientName);
    setEditInvoiceVatRateText(invoice.vatRatePct !== null ? String(invoice.vatRatePct) : "");
    setEditInvoiceNotes(invoice.notes ?? "");
    setEditInvoiceErrors({});
  };

  const handleSaveEditInvoice = (invoice: InvoiceDto) => {
    const form = {
      invoiceNumber:
        editInvoiceNumber.trim() === invoice.invoiceNumber ? undefined : editInvoiceNumber,
      takenInvoiceNumbers: invoices
        .filter((other) => other.id !== invoice.id)
        .map((other) => other.invoiceNumber),
      clientName: editInvoiceClientName,
      vatRateText: editInvoiceVatRateText,
      notes: editInvoiceNotes,
    };
    const errors = validateInvoiceFields(form);
    if (hasFieldErrors(errors)) {
      setEditInvoiceErrors(errors);
      return;
    }
    const payload = buildUpdateInvoiceRequest(form);
    if (!payload) {
      return;
    }
    setEditInvoiceErrors({});
    onUpdateInvoice?.(invoice.id, payload, etagFor(invoice.updatedAt));
    setEditingInvoiceId(null);
  };

  const handleSettingsSubmit = (event: FormEvent) => {
    event.preventDefault();
    const form = {
      defaultHourlyRateText: settingsRateText,
      businessName: settingsBusinessName,
      businessAddress: settingsBusinessAddress,
      businessEmail: settingsBusinessEmail,
      vatNumber: settingsVatNumber,
      invoicePrefix: settingsPrefix,
      nextInvoiceSequenceText: settingsSequenceText,
      defaultPaymentTermsDaysText: settingsTermsText,
    };
    // Every field is checked first: anything the server would refuse shows a line, nothing is sent.
    const errors = validateInvoicingSettingsFields(form);
    const payload = hasFieldErrors(errors) ? null : buildUpdateInvoicingSettingsRequest(form);
    if (!payload) {
      setSettingsErrors(errors);
      return;
    }
    setSettingsErrors({});
    onUpdateSettings?.(payload, settingsEtag);
  };

  /** Clears one settings field's line as soon as it is edited. */
  const clearSettingsError = (field: keyof InvoicingSettingsFieldErrors) => {
    if (settingsErrors[field]) {
      setSettingsErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const renderWorkLogRows = (entries: ReadonlyArray<WorkLogEntryDto>) => (
    <Table appearance="soft" caption={WORK_LOG_LIST.title} className={workLogTable()} stacked>
      <THead>
        <Tr>
          <Th text>{WORK_LOG_LIST.descriptionHeading}</Th>
          <Th>{WORK_LOG_LIST.dateHeading}</Th>
          <Th numeric>{WORK_LOG_LIST.hoursHeading}</Th>
          <Th numeric>{WORK_LOG_LIST.amountHeading}</Th>
          <Th>{WORK_LOG_LIST.statusHeading}</Th>
          <Th align="end">
            <VisuallyHidden>{WORK_LOG_LIST.actionsHeading}</VisuallyHidden>
          </Th>
        </Tr>
      </THead>
      <TBody>
        {entries.map((entry) => {
          const isBilled = isWorkLogEntryLocked(entry);
          if (editingEntryId === entry.id && !isBilled) {
            return (
              <Tr
                key={entry.id}
                id={`work-log-row-${entry.id}`}
                data-testid={`work-log-row-${entry.id}`}
              >
                <Td colSpan={6} text>
                  <div className={entryEditForm()}>
                    <p className={fieldHelper()}>
                      {[formatDisplayDate(entry.date), entry.clientName]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <div className={formGrid()}>
                      <div className={cx(entryEditField(), fullRowField())}>
                        <span aria-hidden="true" className={fieldLabel()}>
                          {WORK_LOG_LIST.descriptionHeading}
                        </span>
                        <TextInput
                          type="text"
                          aria-label="Edit work description"
                          invalid={Boolean(editWorkLogErrors.description)}
                          aria-describedby={
                            editWorkLogErrors.description
                              ? `edit-work-log-description-error-${entry.id}`
                              : undefined
                          }
                          value={editDescription}
                          onChange={(e) => {
                            setEditDescription(e.target.value);
                            if (editWorkLogErrors.description) {
                              setEditWorkLogErrors((prev) => ({
                                ...prev,
                                description: undefined,
                              }));
                            }
                          }}
                        />
                        {editWorkLogErrors.description ? (
                          <span
                            id={`edit-work-log-description-error-${entry.id}`}
                            role="alert"
                            className={fieldError()}
                          >
                            {editWorkLogErrors.description}
                          </span>
                        ) : null}
                      </div>
                      <div className={entryEditField()}>
                        <span aria-hidden="true" className={fieldLabel()}>
                          {WORK_LOG_LIST.hoursHeading}
                        </span>
                        <TextInput
                          type="text"
                          inputMode="decimal"
                          aria-label="Edit hours worked"
                          invalid={Boolean(editWorkLogErrors.hours)}
                          aria-describedby={
                            editWorkLogErrors.hours
                              ? `edit-work-log-hours-error-${entry.id}`
                              : undefined
                          }
                          value={editHours}
                          onChange={(e) => {
                            setEditHours(e.target.value);
                            if (editWorkLogErrors.hours) {
                              setEditWorkLogErrors((prev) => ({
                                ...prev,
                                hours: undefined,
                              }));
                            }
                          }}
                        />
                        {editWorkLogErrors.hours ? (
                          <span
                            id={`edit-work-log-hours-error-${entry.id}`}
                            role="alert"
                            className={fieldError()}
                          >
                            {editWorkLogErrors.hours}
                          </span>
                        ) : null}
                      </div>
                      <div className={entryEditField()}>
                        <span aria-hidden="true" className={fieldLabel()}>
                          {WORK_LOG_LIST.rateHeading}
                        </span>
                        <TextInput
                          type="text"
                          inputMode="decimal"
                          aria-label="Edit hourly rate"
                          invalid={Boolean(editWorkLogErrors.rate)}
                          aria-describedby={
                            editWorkLogErrors.rate
                              ? `edit-work-log-rate-error-${entry.id}`
                              : undefined
                          }
                          value={editRate}
                          onChange={(e) => {
                            setEditRate(e.target.value);
                            if (editWorkLogErrors.rate) {
                              setEditWorkLogErrors((prev) => ({
                                ...prev,
                                rate: undefined,
                              }));
                            }
                          }}
                        />
                        {editWorkLogErrors.rate ? (
                          <span
                            id={`edit-work-log-rate-error-${entry.id}`}
                            role="alert"
                            className={fieldError()}
                          >
                            {editWorkLogErrors.rate}
                          </span>
                        ) : null}
                      </div>
                      <div className={cx(entryEditField(), fullRowField())}>
                        <label className={fieldLabel()} htmlFor={`edit-work-log-notes-${entry.id}`}>
                          {WORK_LOG_FORM.notesLabel}
                        </label>
                        <textarea
                          id={`edit-work-log-notes-${entry.id}`}
                          aria-invalid={editWorkLogErrors.notes ? true : undefined}
                          aria-describedby={
                            editWorkLogErrors.notes
                              ? `edit-work-log-notes-error-${entry.id}`
                              : undefined
                          }
                          className={textAreaStyle()}
                          rows={3}
                          value={editNotes}
                          onChange={(e) => {
                            setEditNotes(e.target.value);
                            if (editWorkLogErrors.notes) {
                              setEditWorkLogErrors((prev) => ({
                                ...prev,
                                notes: undefined,
                              }));
                            }
                          }}
                        />
                        {editWorkLogErrors.notes ? (
                          <span
                            id={`edit-work-log-notes-error-${entry.id}`}
                            role="alert"
                            className={fieldError()}
                          >
                            {editWorkLogErrors.notes}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className={buttonGroup()}>
                      <Button type="button" onClick={() => handleSaveEditWorkLog(entry)}>
                        {WORK_LOG_FORM.saveEdit}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setEditingEntryId(null);
                          setEditWorkLogErrors({});
                        }}
                      >
                        {WORK_LOG_FORM.cancel}
                      </Button>
                    </div>
                  </div>
                </Td>
              </Tr>
            );
          }
          return (
            <Tr
              key={entry.id}
              id={`work-log-row-${entry.id}`}
              data-testid={`work-log-row-${entry.id}`}
            >
              <Td text>
                <div className={entryText()}>
                  {entry.description}
                  {entry.clientName ? (
                    <span className={entryClientText()} data-testid={`work-log-client-${entry.id}`}>
                      <VisuallyHidden>{`${WORK_LOG_LIST.clientHeading}: `}</VisuallyHidden>
                      {entry.clientName}
                    </span>
                  ) : null}
                  {entry.notes ? (
                    <span className={entryNotesText()} data-testid={`work-log-notes-${entry.id}`}>
                      {entry.notes}
                    </span>
                  ) : null}
                </div>
              </Td>
              <Td align="start" label={WORK_LOG_LIST.dateHeading} numeric>
                {formatDisplayDate(entry.date)}
              </Td>
              <Td label={WORK_LOG_LIST.hoursHeading} numeric>
                <div>
                  <span>{hoursText(formatWorkLogHours(entry.hoursWorked))}</span>
                  <span className={entryRateText()}>{ratePerHour(money(entry.hourlyRate))}</span>
                </div>
              </Td>
              <Td label={WORK_LOG_LIST.amountHeading} numeric>
                <span className={numericValue()}>{money(entry.amount)}</span>
              </Td>
              <Td label={WORK_LOG_LIST.statusHeading}>
                <span
                  className={statusPill({
                    tone: isBilled ? "issued" : "draft",
                  })}
                >
                  {isBilled ? WORK_LOG_LIST.billed : WORK_LOG_LIST.unbilled}
                </span>
              </Td>
              <Td align="end" label={WORK_LOG_LIST.actionsHeading}>
                {isBilled ? (
                  <span className={lockedNote()}>{WORK_LOG_LIST.lockedOnInvoice}</span>
                ) : (
                  <div className={rowButtons()}>
                    <IconButton
                      id={`edit-work-log-${entry.id}`}
                      data-testid={`edit-work-log-${entry.id}`}
                      label={editEntryLabel(entry.description)}
                      size="sm"
                      onClick={() => handleStartEditWorkLog(entry)}
                    >
                      <Icon icon={Pencil} size="sm" />
                    </IconButton>
                    <IconButton
                      id={`delete-work-log-${entry.id}`}
                      data-testid={`delete-work-log-${entry.id}`}
                      label={deleteEntryLabel(entry.description)}
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => setDeleteEntryTarget(entry)}
                    >
                      <Icon icon={Trash2} size="sm" />
                    </IconButton>
                  </div>
                )}
              </Td>
            </Tr>
          );
        })}
      </TBody>
    </Table>
  );

  const createInvoiceDialog = (
    <Dialog
      id="create-invoice-dialog"
      open={createInvoiceOpen}
      onOpenChange={(next) => (next ? setCreateInvoiceOpen(true) : handleCloseCreateInvoice())}
      title={createDraftInvoiceTitle(newInvoiceNumber.trim() || nextInvoiceNumberPreview)}
      description={DRAFT_INVOICE_FORM.description}
      size="lg"
    >
      <form
        className={dialogForm()}
        id="create-draft-invoice-form"
        data-testid="create-draft-invoice-form"
        noValidate
        onSubmit={handleCreateInvoiceSubmit}
      >
        <fieldset className={pickerSection()}>
          <legend>{DRAFT_INVOICE_FORM.workToBill}</legend>
          <div className={filterBar()}>
            <ClientFilterField
              id="invoice-pick-client"
              value={effectivePickClient}
              choices={pickClientChoices}
              onChange={(next) => handlePickClient(next)}
            />
            <DateRangeFields
              idPrefix="invoice-pick"
              from={pickFrom}
              onFrom={setPickFrom}
              to={pickTo}
              onTo={setPickTo}
            />
          </div>
          <div className={pickerPanel()}>
            <div className={pickerHeader()}>
              <Checkbox
                id="select-all-shown"
                data-testid="select-all-shown"
                checked={shownSelection === "all"}
                indeterminate={shownSelection === "some"}
                disabled={pickerIds.length === 0}
                label={selectAllShownLabel(pickerIds.length)}
                onChange={() =>
                  setSelectedEntryIds(toggleAllShownWorkLogSelection(liveSelectedIds, pickerIds))
                }
              />
              <p
                className={pickerCount()}
                aria-live="polite"
                id="invoice-pick-count"
                data-testid="invoice-pick-count"
              >
                {selectedEntriesLabel(
                  selectedUnbilledEntries.length,
                  formatWorkLogHours(draftPreviewTotals.totalHours),
                )}
              </p>
            </div>
            {pickEntryAlert.isShown && selectedUnbilledEntries.length === 0 ? (
              <InlineAlert {...pickEntryAlert.alertProps} tone="danger">
                {DRAFT_INVOICE_FORM.pickEntry}
              </InlineAlert>
            ) : null}
            {pickerEntries.length === 0 ? (
              <div className={emptyBox()}>{DRAFT_INVOICE_FORM.noneMatch}</div>
            ) : (
              <ul className={pickerList()} aria-label={DRAFT_INVOICE_FORM.entriesLabel}>
                {pickerEntries.map((entry) => {
                  const isSelected = liveSelectedIds.includes(entry.id);
                  return (
                    <li key={entry.id}>
                      <Checkbox
                        checked={isSelected}
                        disabled={selectionFull && !isSelected}
                        data-testid={`select-work-log-${entry.id}`}
                        id={`select-work-log-${entry.id}`}
                        label={entry.description}
                        hint={
                          <span className={pickerMeta()}>
                            <span>
                              {[
                                formatDisplayDate(entry.date),
                                entry.clientName?.trim() || WORK_LOG_LIST.noClientSet,
                                hoursText(formatWorkLogHours(entry.hoursWorked)),
                              ].join(META_SEPARATOR)}
                              <VisuallyHidden> · </VisuallyHidden>
                            </span>
                            <span className={pickerAmount()}>{money(entry.amount)}</span>
                          </span>
                        }
                        onChange={() => handleToggleSelectEntry(entry.id)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </fieldset>
        {selectionFull ? (
          <p
            className={fieldHelper()}
            id="work-log-selection-full"
            data-testid="work-log-selection-full"
          >
            {selectionFullLine(MAX_INVOICE_ENTRIES)}
          </p>
        ) : null}

        <div className={formGrid()}>
          <FormField
            id="invoice-number"
            label={DRAFT_INVOICE_FORM.invoiceNumberLabel}
            hint={ownInvoiceNumberHint(nextInvoiceNumberPreview)}
            error={createInvoiceErrors.invoiceNumber}
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="invoice-number"
                type="text"
                autoComplete="off"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                value={newInvoiceNumber}
                onChange={(e) => {
                  setNewInvoiceNumber(e.target.value);
                  if (createInvoiceErrors.invoiceNumber) {
                    setCreateInvoiceErrors((prev) => ({
                      ...prev,
                      invoiceNumber: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>

          <FormField
            id="invoice-client-name"
            label={DRAFT_INVOICE_FORM.clientNameLabel}
            error={createInvoiceErrors.clientName}
            required
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="invoice-client-name"
                type="text"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                placeholder={DRAFT_INVOICE_FORM.clientNameHint}
                value={newClientName}
                onChange={(e) => {
                  setNewClientName(e.target.value);
                  setClientNameAutoFilled(false);
                  if (createInvoiceErrors.clientName) {
                    setCreateInvoiceErrors((prev) => ({
                      ...prev,
                      clientName: undefined,
                    }));
                  }
                }}
                required={field.required}
              />
            )}
          </FormField>

          <FormField
            id="invoice-client-email"
            label={DRAFT_INVOICE_FORM.clientEmailLabel}
            error={createInvoiceErrors.clientEmail}
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="invoice-client-email"
                type="email"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                placeholder={DRAFT_INVOICE_FORM.clientEmailHint}
                value={newClientEmail}
                onChange={(e) => {
                  setNewClientEmail(e.target.value);
                  if (createInvoiceErrors.clientEmail) {
                    setCreateInvoiceErrors((prev) => ({
                      ...prev,
                      clientEmail: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>

          <FormField id="invoice-issue-date" label={DRAFT_INVOICE_FORM.issueDateLabel} required>
            {(field) => (
              <DatePicker
                {...controlProps(field)}
                clearable={false}
                value={newIssueDate}
                onValueChange={setNewIssueDate}
              />
            )}
          </FormField>

          <FormField
            id="invoice-client-address"
            label={DRAFT_INVOICE_FORM.clientAddressLabel}
            error={createInvoiceErrors.clientAddress}
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="invoice-client-address"
                type="text"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                placeholder={DRAFT_INVOICE_FORM.clientAddressHint}
                value={newClientAddress}
                onChange={(e) => {
                  setNewClientAddress(e.target.value);
                  if (createInvoiceErrors.clientAddress) {
                    setCreateInvoiceErrors((prev) => ({
                      ...prev,
                      clientAddress: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>

          <FormField
            id="invoice-vat-rate"
            label={DRAFT_INVOICE_FORM.vatRateLabel}
            hint={DRAFT_INVOICE_FORM.vatRateHint}
            error={createInvoiceErrors.vatRate}
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="invoice-vat-rate"
                type="text"
                inputMode="decimal"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                value={newVatRateText}
                onChange={(e) => {
                  setNewVatRateText(e.target.value);
                  if (createInvoiceErrors.vatRate) {
                    setCreateInvoiceErrors((prev) => ({
                      ...prev,
                      vatRate: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>

          <FormField
            id="invoice-notes"
            label={DRAFT_INVOICE_FORM.notesLabel}
            error={createInvoiceErrors.notes}
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="invoice-notes"
                type="text"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                placeholder={DRAFT_INVOICE_FORM.notesHint}
                value={newNotes}
                onChange={(e) => {
                  setNewNotes(e.target.value);
                  if (createInvoiceErrors.notes) {
                    setCreateInvoiceErrors((prev) => ({
                      ...prev,
                      notes: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>
        </div>

        <div className={totalsPanel()} id="draft-invoice-totals" data-testid="draft-invoice-totals">
          <div className={totalsRow()}>
            <span>{DRAFT_INVOICE_FORM.subtotal}</span>
            <span>{money(draftPreviewTotals.subtotal)}</span>
          </div>
          {shouldShowDraftVatRow(draftPreviewTotals) ? (
            <>
              <div className={totalsRow()}>
                <span>{DRAFT_INVOICE_FORM.vatNumber}</span>
                <span>{settings.vatNumber ?? DRAFT_INVOICE_FORM.notSet}</span>
              </div>
              <div className={totalsRow()}>
                <span>{invoiceVatRateLabel(draftPreviewTotals.vatRatePct)}</span>
                <span>{money(draftPreviewTotals.vatAmount)}</span>
              </div>
            </>
          ) : null}
          <div className={totalsRow({ total: true })}>
            <span>{DRAFT_INVOICE_FORM.total}</span>
            <span>{money(draftPreviewTotals.total)}</span>
          </div>
        </div>

        <p className={fieldHelper()}>{paymentTermsLabel(settings.defaultPaymentTermsDays)}</p>

        <FormActions>
          <Button type="button" variant="ghost" onClick={handleCloseCreateInvoice}>
            {DRAFT_INVOICE_FORM.cancel}
          </Button>
          <Button
            type="submit"
            id="create-draft-invoice-btn"
            data-testid="create-draft-invoice-btn"
            pending={isSubmitting}
          >
            {DRAFT_INVOICE_FORM.submit}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );

  const logWorkDialog = (
    <Dialog
      id="log-work-dialog"
      open={logWorkOpen}
      onOpenChange={handleLogWorkOpenChange}
      initialFocus={() => workDescriptionRef.current}
      title={WORK_LOG_FORM.title}
      description={WORK_LOG_FORM.subtitle}
      size="lg"
    >
      <form
        className={dialogForm()}
        id="add-work-log-form"
        data-testid="add-work-log-form"
        noValidate
        onSubmit={handleAddWorkLogSubmit}
      >
        {logWorkError ? (
          <InlineAlert id="log-work-error" data-testid="log-work-error" tone="danger">
            {logWorkError}
          </InlineAlert>
        ) : null}
        <div className={formGrid()}>
          <FormField
            id="work-log-date"
            label={WORK_LOG_FORM.dateLabel}
            error={addWorkLogErrors.date}
            required
          >
            {(field) => (
              <DatePicker
                {...controlProps(field)}
                clearable={false}
                value={entryDate}
                onValueChange={(next) => {
                  setEntryDate(next);
                  if (addWorkLogErrors.date) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      date: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>

          <FormField
            id="work-log-description"
            label={WORK_LOG_FORM.descriptionLabel}
            error={addWorkLogErrors.description}
            required
            className={wideField()}
          >
            {(field) => (
              <TextInput
                ref={workDescriptionRef}
                id={field.id}
                data-testid="work-log-description"
                type="text"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                placeholder={WORK_LOG_FORM.descriptionHint}
                value={entryDescription}
                onChange={(e) => {
                  setEntryDescription(e.target.value);
                  if (addWorkLogErrors.description) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      description: undefined,
                    }));
                  }
                }}
                required={field.required}
              />
            )}
          </FormField>

          <FormField
            id="work-log-client"
            label={WORK_LOG_FORM.clientLabel}
            error={addWorkLogErrors.clientName}
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="work-log-client"
                type="text"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                placeholder={WORK_LOG_FORM.clientHint}
                value={entryClientName}
                onChange={(e) => {
                  setEntryClientName(e.target.value);
                  if (addWorkLogErrors.clientName) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      clientName: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>

          <FormField
            id="work-log-hours"
            label={WORK_LOG_FORM.hoursLabel}
            error={addWorkLogErrors.hours}
            required
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="work-log-hours"
                type="text"
                inputMode="decimal"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                value={entryHours}
                onChange={(e) => {
                  setEntryHours(e.target.value);
                  if (addWorkLogErrors.hours) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      hours: undefined,
                    }));
                  }
                }}
                required={field.required}
              />
            )}
          </FormField>

          <FormField
            id="work-log-rate"
            label={WORK_LOG_FORM.rateLabel}
            hint={defaultRateHint(
              settings.defaultHourlyRate !== null ? money(settings.defaultHourlyRate) : null,
            )}
            error={addWorkLogErrors.rate}
            required
          >
            {(field) => (
              <TextInput
                id={field.id}
                data-testid="work-log-rate"
                type="text"
                inputMode="decimal"
                invalid={field.invalid}
                aria-describedby={field.describedBy}
                value={entryRate}
                onChange={(e) => {
                  setEntryRate(e.target.value);
                  if (addWorkLogErrors.rate) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      rate: undefined,
                    }));
                  }
                }}
                required={field.required}
              />
            )}
          </FormField>

          <FormField
            id="work-log-notes"
            label={WORK_LOG_FORM.notesLabel}
            hint={WORK_LOG_FORM.notesHint}
            error={addWorkLogErrors.notes}
            className={fullRowField()}
          >
            {(field) => (
              <textarea
                id={field.id}
                data-testid="work-log-notes"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textAreaStyle()}
                rows={3}
                value={entryNotes}
                onChange={(e) => {
                  setEntryNotes(e.target.value);
                  if (addWorkLogErrors.notes) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      notes: undefined,
                    }));
                  }
                }}
              />
            )}
          </FormField>
        </div>

        <div className={footerNote()}>
          <span className={footerFigure()} id="live-entry-amount" data-testid="live-entry-amount">
            {lineAmountLabel(liveEntryAmount !== null ? money(liveEntryAmount) : null)}
          </span>
          <span>{WORK_LOG_FORM.incomeSource}</span>
        </div>

        <FormActions>
          <Button type="button" variant="ghost" onClick={() => handleLogWorkOpenChange(false)}>
            {WORK_LOG_FORM.cancel}
          </Button>
          <Button
            type="submit"
            id="submit-work-log-btn"
            data-testid="submit-work-log-btn"
            pending={isSubmitting}
          >
            {WORK_LOG_FORM.addSubmit}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );

  const workLogPanel = (
    <div className={workspaceStack()}>
      {logWorkDialog}
      {createInvoiceDialog}
      {workTimer ? (
        <WorkTimerCard
          {...workTimer}
          entries={timerEntries}
          defaultRateText={initialWorkLogDefaults.hourlyRateText}
          pending={isSubmitting}
          now={now}
        />
      ) : null}
      <section className={sectionCard()} aria-label={WORK_LOG_LIST.title}>
        <div className={sectionHeaderRow()}>
          <h2 className={sectionTitle()}>{WORK_LOG_LIST.title}</h2>
          <div className={sectionActions()}>
            <Button
              type="button"
              id="log-work-btn"
              data-testid="log-work-btn"
              disabled={isSubmitting}
              onClick={() => handleLogWorkOpenChange(true)}
            >
              <Icon icon={Plus} size="sm" />
              {WORK_LOG_FORM.title}
            </Button>
            <Button
              type="button"
              id="create-invoice-btn"
              data-testid="create-invoice-btn"
              variant="secondary"
              disabled={savedPage.kpis.unbilledEntryCount === 0 || isSubmitting}
              onClick={handleOpenCreateInvoice}
            >
              {DRAFT_INVOICE_FORM.open}
            </Button>
            <Button
              type="button"
              id="export-work-logs-csv-btn"
              data-testid="export-work-logs-csv-btn"
              variant="secondary"
              disabled={filteredWorkLogs.length === 0}
              onClick={handleExportWorkLogsCsv}
            >
              {INVOICING_EXPORT.workLogCsv}
            </Button>
          </div>
        </div>
        {workLogs.length === 0 ? null : (
          <div className={filterBar()}>
            <FormField id="work-log-filter-status" label={WORK_LOG_LIST.filterLabel}>
              {(field) => (
                <Select
                  id={field.id}
                  data-testid="work-log-filter-status"
                  value={billedFilter}
                  onChange={(e) => {
                    const filter = oneOf(WORK_LOG_BILLED_FILTERS, e.target.value);
                    if (filter) {
                      setBilledFilter(filter);
                    }
                  }}
                >
                  {WORK_LOG_FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>

            <FormField id="work-log-search" label={WORK_LOG_LIST.searchLabel}>
              {(field) => (
                <TextInput
                  id={field.id}
                  data-testid="work-log-search"
                  type="text"
                  placeholder={WORK_LOG_LIST.searchHint}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              )}
            </FormField>

            <ClientFilterField
              id="work-log-filter-client"
              value={listClient}
              choices={clientChoices}
              onChange={setClientFilter}
            />
            <DateRangeFields
              idPrefix="work-log-filter"
              from={fromDate}
              onFrom={setFromDate}
              to={toDate}
              onTo={setToDate}
            />
          </div>
        )}

        {workLogSplit.totalCount === 0 ? (
          <div className={emptyBox()}>
            {workLogs.length === 0 ? WORK_LOG_LIST.nothingYet : WORK_LOG_LIST.empty}
          </div>
        ) : workLogSplit.hasOverflow ? (
          <>
            {renderWorkLogRows(workLogSplit.visible)}
            <CollapsibleDrawer
              title={showAllWorkLogEntries(workLogSplit.totalCount)}
              defaultOpen={false}
            >
              {renderWorkLogRows(workLogSplit.overflow)}
            </CollapsibleDrawer>
          </>
        ) : (
          renderWorkLogRows(workLogSplit.visible)
        )}
      </section>
    </div>
  );

  const invoicesPanel = (
    <div className={sectionCard()}>
      <div className={sectionHeaderRow()}>
        <div>
          <h2 className={sectionTitle()}>{INVOICING_SECTIONS.invoicesTitle}</h2>
          <p className={sectionSubtitle()}>{INVOICING_SECTIONS.invoicesSubtitle}</p>
        </div>
        <Button
          type="button"
          id="export-invoices-csv-btn"
          data-testid="export-invoices-csv-btn"
          variant="secondary"
          disabled={invoices.length === 0}
          onClick={handleExportInvoicesCsv}
        >
          {INVOICING_EXPORT.invoicesCsv}
        </Button>
      </div>

      <LazyHistoryBars
        bars={selectPaidInvoiceBars(invoices, todayIso)}
        of="invoices"
        id="invoices-paid-each-month"
      />

      {savedPage.invoiceCount === 0 ? (
        <div className={emptyBox()}>{INVOICE_ACTIONS.emptyOnWeb}</div>
      ) : (
        <div className={invoiceCardList()}>
          {savedPage.invoices.map(({ invoice, metaParts, notes, actions, showVat }) => {
            const isEditing = editingInvoiceId === invoice.id;
            const invoiceIfMatch = etagFor(invoice.updatedAt);
            const otherIncomeLine =
              selfAssessmentOn && invoice.paidDate && !actions.isSyncedToTax
                ? otherSelfEmployedIncomeLine(
                    getUkTaxYearForDate(invoice.paidDate),
                    otherIncomeTaxYears,
                  )
                : null;
            return (
              <article
                key={invoice.id}
                className={invoiceCard()}
                id={`invoice-card-${invoice.id}`}
                data-testid={`invoice-card-${invoice.id}`}
              >
                <div className={sectionHeaderRow()}>
                  <div>
                    <div className={sectionTitle()}>
                      {invoiceTitle(invoice.invoiceNumber, invoice.clientName)}
                    </div>
                    <div className={fieldHelper()}>
                      {metaParts
                        .filter((part) => ukRules || part.kind !== "tax-year")
                        .map(formatMetaPart)
                        .join(META_SEPARATOR)}
                    </div>
                  </div>
                  <div className={statusGroup()}>
                    <span className={statusPill({ tone: invoice.status })}>
                      {STATUS_LABELS[invoice.status]}
                    </span>
                    {actions.canRestoreDraft ? (
                      <IconButton
                        id={`restore-invoice-${invoice.id}`}
                        data-testid={`restore-invoice-${invoice.id}`}
                        label={restoreToDraftLabel(invoice.invoiceNumber)}
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => onRestoreInvoice?.(invoice.id, invoiceIfMatch)}
                      >
                        <Icon icon={RotateCcw} size="sm" />
                      </IconButton>
                    ) : null}
                  </div>
                </div>

                <div className={totalsGrid()}>
                  <div>
                    <div className={fieldHelper()}>
                      {voidedLinesMissing(invoice)
                        ? INVOICE_CARD.hoursAndEntries
                        : invoiceHoursLabel(invoice.lineCount)}
                    </div>
                    <div className={numericValue()}>
                      {voidedLinesMissing(invoice)
                        ? INVOICE_CARD.entriesNotKept
                        : hoursText(formatWorkLogHours(invoice.totalHours))}
                    </div>
                  </div>
                  <div>
                    <div className={fieldHelper()}>{INVOICE_CARD.subtotal}</div>
                    <div className={numericValue()}>{money(invoice.subtotal)}</div>
                  </div>
                  {showVat ? (
                    <>
                      <div>
                        <div className={fieldHelper()}>
                          {invoiceVatLabel(invoice.vatRatePct, settings.vatNumber)}
                        </div>
                        <div className={numericValue()}>{money(invoice.vatAmount)}</div>
                      </div>
                      <div>
                        <div className={fieldHelper()}>{INVOICE_CARD.totalWithVat}</div>
                        <div className={numericValue()}>{money(invoice.total)}</div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <div className={fieldHelper()}>{INVOICE_CARD.total}</div>
                      <div className={numericValue()}>{money(invoice.total)}</div>
                    </div>
                  )}
                </div>

                {isEditing && actions.canEditDraft ? (
                  <div className={formGrid()}>
                    <FormField
                      id={`edit-invoice-number-${invoice.id}`}
                      label={INVOICE_EDIT_FORM.invoiceNumberLabel}
                      error={editInvoiceErrors.invoiceNumber}
                    >
                      {(field) => (
                        <TextInput
                          id={field.id}
                          data-testid={`edit-invoice-number-${invoice.id}`}
                          type="text"
                          autoComplete="off"
                          invalid={field.invalid}
                          aria-describedby={field.describedBy}
                          value={editInvoiceNumber}
                          onChange={(e) => {
                            setEditInvoiceNumber(e.target.value);
                            if (editInvoiceErrors.invoiceNumber) {
                              setEditInvoiceErrors((prev) => ({
                                ...prev,
                                invoiceNumber: undefined,
                              }));
                            }
                          }}
                        />
                      )}
                    </FormField>
                    <FormField
                      id={`edit-invoice-client-${invoice.id}`}
                      label={INVOICE_EDIT_FORM.clientNameLabel}
                      error={editInvoiceErrors.clientName}
                    >
                      {(field) => (
                        <TextInput
                          id={field.id}
                          data-testid={`edit-invoice-client-${invoice.id}`}
                          type="text"
                          invalid={field.invalid}
                          aria-describedby={field.describedBy}
                          value={editInvoiceClientName}
                          onChange={(e) => {
                            setEditInvoiceClientName(e.target.value);
                            if (editInvoiceErrors.clientName) {
                              setEditInvoiceErrors((prev) => ({
                                ...prev,
                                clientName: undefined,
                              }));
                            }
                          }}
                        />
                      )}
                    </FormField>
                    <FormField
                      id={`edit-invoice-vat-${invoice.id}`}
                      label={INVOICE_EDIT_FORM.vatRateLabel}
                      hint={INVOICE_EDIT_FORM.vatRateHint}
                      error={editInvoiceErrors.vatRate}
                    >
                      {(field) => (
                        <TextInput
                          id={field.id}
                          data-testid={`edit-invoice-vat-${invoice.id}`}
                          type="text"
                          inputMode="decimal"
                          invalid={field.invalid}
                          aria-describedby={field.describedBy}
                          value={editInvoiceVatRateText}
                          onChange={(e) => {
                            setEditInvoiceVatRateText(e.target.value);
                            if (editInvoiceErrors.vatRate) {
                              setEditInvoiceErrors((prev) => ({
                                ...prev,
                                vatRate: undefined,
                              }));
                            }
                          }}
                        />
                      )}
                    </FormField>
                    <FormField
                      id={`edit-invoice-notes-${invoice.id}`}
                      label={INVOICE_EDIT_FORM.notesLabel}
                      error={editInvoiceErrors.notes}
                    >
                      {(field) => (
                        <TextInput
                          id={field.id}
                          data-testid={`edit-invoice-notes-${invoice.id}`}
                          type="text"
                          invalid={field.invalid}
                          aria-describedby={field.describedBy}
                          value={editInvoiceNotes}
                          onChange={(e) => {
                            setEditInvoiceNotes(e.target.value);
                            if (editInvoiceErrors.notes) {
                              setEditInvoiceErrors((prev) => ({
                                ...prev,
                                notes: undefined,
                              }));
                            }
                          }}
                        />
                      )}
                    </FormField>
                  </div>
                ) : null}

                {otherIncomeLine ? (
                  <InlineAlert
                    id={`sync-warning-${invoice.id}`}
                    data-testid={`sync-warning-${invoice.id}`}
                    tone="warning"
                  >
                    <span className={figuresInText()}>{otherIncomeLine}</span>
                  </InlineAlert>
                ) : null}
                <div className={actionRow()}>
                  <span className={fieldHelper()}>
                    {notes?.hasNotes ? invoiceNotesText(notes.text) : notes && INVOICE_CARD.noNotes}
                  </span>
                  <div className={buttonGroup()}>
                    {actions.canEditDraft ? (
                      isEditing ? (
                        <>
                          <Button type="button" onClick={() => handleSaveEditInvoice(invoice)}>
                            {INVOICE_EDIT_FORM.save}
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              setEditingInvoiceId(null);
                              setEditInvoiceErrors({});
                            }}
                          >
                            {INVOICE_EDIT_FORM.cancel}
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleStartEditInvoice(invoice)}
                        >
                          {INVOICE_CARD.editDraft}
                        </Button>
                      )
                    ) : null}
                    {actions.canIssue && !isEditing ? (
                      <Button
                        type="button"
                        id={`issue-invoice-${invoice.id}`}
                        data-testid={`issue-invoice-${invoice.id}`}
                        onClick={() => onIssueInvoice?.(invoice.id, invoiceIfMatch)}
                      >
                        {INVOICE_CARD.issue}
                      </Button>
                    ) : null}
                    {actions.canMarkPaid ? (
                      <Button
                        type="button"
                        id={`mark-paid-${invoice.id}`}
                        data-testid={`mark-paid-${invoice.id}`}
                        disabled={isSubmitting}
                        onClick={() => handleOpenPaidDate(invoice)}
                      >
                        {INVOICE_CARD.markPaid}
                      </Button>
                    ) : null}
                    {actions.canVoid ? (
                      <Button
                        type="button"
                        id={actions.canMarkPaid ? `void-invoice-${invoice.id}` : undefined}
                        data-testid={actions.canMarkPaid ? `void-invoice-${invoice.id}` : undefined}
                        variant="secondary"
                        onClick={() => onVoidInvoice?.(invoice.id, invoiceIfMatch)}
                      >
                        {INVOICE_CARD.void}
                      </Button>
                    ) : null}
                    {actions.canDeleteDraft ? (
                      <Button
                        type="button"
                        variant="dangerSubtle"
                        onClick={() => onDeleteInvoice?.(invoice.id)}
                      >
                        {INVOICE_CARD.deleteDraft}
                      </Button>
                    ) : null}

                    {selfAssessmentOn && invoice.status === "paid" ? (
                      actions.isSyncedToTax ? (
                        <>
                          <span
                            id={`synced-badge-${invoice.id}`}
                            data-testid={`synced-badge-${invoice.id}`}
                            className={statusPill({ tone: "paid" })}
                          >
                            {INVOICE_CARD.synced}
                          </span>
                          <Button asChild variant="secondary">
                            <a
                              id={`view-self-assessment-${invoice.id}`}
                              data-testid={`view-self-assessment-${invoice.id}`}
                              href="/app/self-assessment"
                            >
                              {INVOICE_CARD.viewSelfAssessment}
                            </a>
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            type="button"
                            id={`sync-to-tax-${invoice.id}`}
                            data-testid={`sync-to-tax-${invoice.id}`}
                            aria-describedby={
                              otherIncomeLine ? `sync-warning-${invoice.id}` : undefined
                            }
                            disabled={isSubmitting}
                            onClick={() => onSyncInvoiceToTax?.(invoice.id, invoiceIfMatch)}
                          >
                            {INVOICE_CARD.syncToTax}
                          </Button>
                          <span className={fieldHelper()}>{INVOICE_CARD.syncHelper}</span>
                        </>
                      )
                    ) : null}

                    {actions.canChangePayment ? (
                      <>
                        <Button
                          type="button"
                          id={`change-paid-date-${invoice.id}`}
                          data-testid={`change-paid-date-${invoice.id}`}
                          variant="secondary"
                          disabled={isSubmitting}
                          onClick={() => handleOpenPaidDate(invoice)}
                        >
                          {INVOICE_CARD.changePaidDate}
                        </Button>
                        <Button
                          type="button"
                          id={`mark-unpaid-${invoice.id}`}
                          data-testid={`mark-unpaid-${invoice.id}`}
                          variant="secondary"
                          disabled={isSubmitting}
                          onClick={() => {
                            setMarkUnpaidTarget(invoice);
                            setMarkUnpaidOpen(true);
                          }}
                        >
                          {INVOICE_CARD.markUnpaid}
                        </Button>
                      </>
                    ) : null}
                    {actions.canPrint ? (
                      <Button
                        type="button"
                        id={`print-invoice-${invoice.id}`}
                        data-testid={`print-invoice-${invoice.id}`}
                        variant="secondary"
                        onClick={() => handleOpenPrintView(invoice.id)}
                      >
                        {INVOICE_CARD.print}
                      </Button>
                    ) : null}
                  </div>
                  {printAskedId === invoice.id && isPrintSlow ? (
                    <InlineAlert tone="info">{LATE_PART.opening}</InlineAlert>
                  ) : null}
                  {printAskedId === invoice.id && printFailed ? (
                    <InlineAlert tone="danger">{LATE_PART.openFailed}</InlineAlert>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  const settingsPanel = (
    <form
      className={sectionCard()}
      id="invoicing-settings-form"
      data-testid="invoicing-settings-form"
      noValidate
      onSubmit={handleSettingsSubmit}
    >
      <div className={sectionHeaderRow()}>
        <div>
          <h2 className={sectionTitle()}>{INVOICING_SECTIONS.settings}</h2>
          <p className={sectionSubtitle()}>{INVOICING_SECTIONS.settingsSubtitle}</p>
        </div>
      </div>

      <div className={formGrid()}>
        <FormField
          id="settings-default-rate"
          label={INVOICING_SETTINGS_FORM.defaultHourlyRateLabel}
          error={settingsErrors.defaultHourlyRate}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-default-rate"
              type="text"
              inputMode="decimal"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsRateText}
              onChange={(e) => {
                setSettingsRateText(e.target.value);
                clearSettingsError("defaultHourlyRate");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-business-name"
          label={INVOICING_SETTINGS_FORM.businessNameLabel}
          error={settingsErrors.businessName}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-business-name"
              type="text"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsBusinessName}
              onChange={(e) => {
                setSettingsBusinessName(e.target.value);
                clearSettingsError("businessName");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-business-email"
          label={INVOICING_SETTINGS_FORM.businessEmailLabel}
          error={settingsErrors.businessEmail}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-business-email"
              type="email"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsBusinessEmail}
              onChange={(e) => {
                setSettingsBusinessEmail(e.target.value);
                clearSettingsError("businessEmail");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-business-address"
          label={INVOICING_SETTINGS_FORM.businessAddressLabel}
          error={settingsErrors.businessAddress}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-business-address"
              type="text"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsBusinessAddress}
              onChange={(e) => {
                setSettingsBusinessAddress(e.target.value);
                clearSettingsError("businessAddress");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-vat-number"
          label={INVOICING_SETTINGS_FORM.vatNumberLabel}
          error={settingsErrors.vatNumber}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-vat-number"
              type="text"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsVatNumber}
              onChange={(e) => {
                setSettingsVatNumber(e.target.value);
                clearSettingsError("vatNumber");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-invoice-prefix"
          label={INVOICING_SETTINGS_FORM.invoicePrefixLabel}
          error={settingsErrors.invoicePrefix}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-invoice-prefix"
              type="text"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsPrefix}
              onChange={(e) => {
                setSettingsPrefix(e.target.value);
                clearSettingsError("invoicePrefix");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-next-sequence"
          label={INVOICING_SETTINGS_FORM.nextInvoiceSequenceLabel}
          error={settingsErrors.nextInvoiceSequence}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-next-sequence"
              type="text"
              inputMode="numeric"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsSequenceText}
              onChange={(e) => {
                setSettingsSequenceText(e.target.value);
                clearSettingsError("nextInvoiceSequence");
              }}
            />
          )}
        </FormField>

        <FormField
          id="settings-payment-terms"
          label={INVOICING_SETTINGS_FORM.defaultPaymentTermsDaysLabel}
          error={settingsErrors.defaultPaymentTermsDays}
        >
          {(field) => (
            <TextInput
              id={field.id}
              data-testid="settings-payment-terms"
              type="text"
              inputMode="numeric"
              invalid={field.invalid}
              aria-describedby={field.describedBy}
              value={settingsTermsText}
              onChange={(e) => {
                setSettingsTermsText(e.target.value);
                clearSettingsError("defaultPaymentTermsDays");
              }}
            />
          )}
        </FormField>
      </div>

      <div className={actionRow()}>
        <span className={fieldHelper()}>{nextInvoiceFormatLine(nextInvoiceNumberPreview)}</span>
        <Button
          type="submit"
          id="save-invoicing-settings-btn"
          data-testid="save-invoicing-settings-btn"
          disabled={isSubmitting}
        >
          {INVOICING_SETTINGS_FORM.save}
        </Button>
      </div>
    </form>
  );

  // Someone new sees no strip of zeros: it appears with the first entry or invoice.
  const nothingYet = workLogs.length === 0 && invoices.length === 0;

  return (
    <PageBody>
      {PrintDialog ? (
        <PrintDialog
          invoice={printingInvoice}
          settings={settings}
          onClose={() => setPrintingInvoiceId(null)}
        />
      ) : null}

      <div className={workspaceStack()} id="invoicing-workspace" data-testid="invoicing-workspace">
        <PageHeader
          titleAside={<PageHelp page="invoicing" />}
          title={INVOICING_PAGE.title}
          subtitle={INVOICING_PAGE.description}
        />

        {nothingYet ? null : (
          <KpiStrip columns={ukRules ? 4 : 3}>
            {savedPage.kpiItems
              .filter((item) => ukRules || item.key !== "paid-in-tax-year")
              .map((item) => {
                switch (item.key) {
                  case "unbilled-hours":
                    return (
                      <KpiCard
                        key={item.key}
                        label={INVOICING_STRIP.unbilledHours}
                        value={hoursText(item.hoursFormatted)}
                        subtext={unbilledEntriesCaption(item.entryCount)}
                      />
                    );
                  case "unbilled-amount":
                    return (
                      <KpiCard
                        key={item.key}
                        label={INVOICING_STRIP.unbilledAmount}
                        value={money(item.amount)}
                        subtext={unbilledAmountCaption(money(item.draftAmount), item.draftCount)}
                      />
                    );
                  case "outstanding-invoices":
                    return (
                      <KpiCard
                        key={item.key}
                        label={INVOICING_STRIP.outstandingInvoices}
                        value={money(item.amount)}
                        subtext={issuedCountCaption(item.issuedCount)}
                      />
                    );
                  case "paid-in-tax-year":
                    return (
                      <KpiCard
                        key={item.key}
                        label={paidInTaxYearLabel(item.taxYear)}
                        value={money(item.amount)}
                        subtext={paidInTaxYearCaption(money(item.subtotal), item.paidCount)}
                      />
                    );
                  default: {
                    const exhaustive: never = item;
                    return exhaustive;
                  }
                }
              })}
          </KpiStrip>
        )}

        {actionError ? (
          <InlineAlert
            id="invoicing-action-error"
            data-testid="invoicing-action-error"
            tone="danger"
          >
            {actionError}
          </InlineAlert>
        ) : null}

        <ConfirmDialog
          id="delete-work-log-dialog"
          scope="single"
          tone="danger"
          open={deleteEntryTarget !== null}
          pending={isSubmitting}
          title={deleteWorkLogTitle(deleteEntryTarget?.description ?? "")}
          description={WORK_LOG_FORM.deleteConfirmMessage}
          confirmLabel={WORK_LOG_FORM.deleteConfirmLabel}
          onOpenChange={(next) => {
            if (!next) {
              setDeleteEntryTarget(null);
            }
          }}
          onConfirm={() => {
            if (deleteEntryTarget) {
              onDeleteWorkLog?.(deleteEntryTarget.id);
            }
            setDeleteEntryTarget(null);
          }}
        />

        {plusPrompt ? <PlusPrompt kind={plusPrompt} refused /> : null}

        <MarkPaidDialog
          open={markPaidOpen}
          invoice={markPaidTarget}
          payment={
            markPaidTarget?.paidDate
              ? {
                  paidDate: markPaidTarget.paidDate,
                  recordDate: markPaidTarget.taxRecordId
                    ? (taxRecordOf(markPaidTarget)?.date ?? markPaidTarget.paidDate)
                    : null,
                }
              : null
          }
          otherIncomeTaxYears={otherIncomeTaxYears}
          todayIso={markPaidToday}
          ukRules={ukRules}
          selfAssessmentOn={selfAssessmentOn}
          onCancel={() => setMarkPaidOpen(false)}
          onConfirm={(paidDate, addToSelfAssessment) => {
            if (markPaidTarget?.paidDate) {
              onChangeInvoicePaidDate?.(
                markPaidTarget.id,
                { paidDate },
                etagFor(markPaidTarget.updatedAt),
              );
            } else if (markPaidTarget) {
              onMarkInvoicePaid?.(
                markPaidTarget.id,
                { paidDate, addToSelfAssessment },
                etagFor(markPaidTarget.updatedAt),
              );
            }
            setMarkPaidOpen(false);
          }}
        />

        <ConfirmDialog
          id="mark-unpaid-dialog"
          scope="single"
          open={markUnpaidOpen}
          pending={isSubmitting}
          title={markUnpaidTitle(markUnpaidTarget?.invoiceNumber ?? "")}
          description={
            <span className={figuresInText()}>
              {markUnpaidTarget?.taxRecordId
                ? `${MARK_UNPAID.message} ${
                    unpaidRecord
                      ? markUnpaidRecordRemoved(
                          money(unpaidRecord.amount),
                          formatDisplayDate(unpaidRecord.date),
                        )
                      : MARK_UNPAID.recordRemoved
                  }`
                : MARK_UNPAID.message}
            </span>
          }
          confirmLabel={MARK_UNPAID.confirm}
          onOpenChange={setMarkUnpaidOpen}
          onConfirm={() => {
            if (markUnpaidTarget) {
              onMarkInvoiceUnpaid?.(markUnpaidTarget.id, etagFor(markUnpaidTarget.updatedAt));
            }
            setMarkUnpaidOpen(false);
          }}
        />

        <Tabs
          aria-label={INVOICING_PAGE.sectionsLabel}
          items={[
            { value: "work-log", label: INVOICING_SECTIONS.workLog },
            { value: "invoices", label: invoicesSectionLabel(savedPage.invoiceCount) },
            { value: "settings", label: INVOICING_SECTIONS.settings },
          ]}
          value={activeTab}
          onValueChange={setActiveTab}
          panels={{
            "work-log": workLogPanel,
            invoices: invoicesPanel,
            settings: settingsPanel,
          }}
        />

        {notice}
      </div>
    </PageBody>
  );
};

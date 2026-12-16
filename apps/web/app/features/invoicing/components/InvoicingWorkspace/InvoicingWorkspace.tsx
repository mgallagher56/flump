import { etagFor } from "@flump/api-contract";
import type {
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
  buildCreateInvoiceRequest,
  buildCreateWorkLogRequest,
  buildInvoicePrintModel,
  buildInvoicesCsvExport,
  buildUpdateInvoiceRequest,
  buildUpdateInvoicingSettingsRequest,
  buildUpdateWorkLogRequest,
  buildWorkLogsCsvExport,
  defaultWorkLogFormValues,
  filterWorkLogEntries,
  formatWorkLogHours,
  hasFieldErrors,
  invoicingMoneyFractionDigits,
  isWorkLogEntryLocked,
  isWorkLogSelectionFull,
  listWorkLogClients,
  MAX_INVOICE_ENTRIES,
  previewDraftInvoiceTotals,
  previewWorkLogAmount,
  selectInvoicingPage,
  selectUnbilledWorkLogEntries,
  shouldShowDraftVatRow,
  splitWorkLogEntries,
  toggleAllShownWorkLogSelection,
  toggleWorkLogSelection,
  validateInvoiceFields,
  validateInvoicingSettingsFields,
  validateWorkLogFields,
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
import { Pencil, Plus, RotateCcw, Trash2 } from "@flump/icons/web";
import {
  Checkbox,
  CollapsibleDrawer,
  ConfirmDialog,
  Dialog,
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
  Tabs,
} from "@repo/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FC, FormEvent, ReactNode } from "react";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { downloadCsv } from "~/utils/downloadCsv";
import { oneOf } from "~/utils/optionValue";
import { MarkPaidDialog } from "../MarkPaidDialog/MarkPaidDialog";
import {
  actionRow,
  buttonGroup,
  dataTable,
  dataTableWrapper,
  dateRangeFieldset,
  emptyBox,
  entryNotesText,
  fieldError,
  fieldGroup,
  fieldHelper,
  fieldLabel,
  filterBar,
  formGrid,
  fullRowField,
  invoiceCard,
  invoiceCardList,
  pickerList,
  pickerToolbar,
  numericValue,
  primaryButton,
  printColumns,
  printHide,
  printSheet,
  printTotalRow,
  printTotalsBox,
  secondaryButton,
  sectionCard,
  sectionHeaderRow,
  sectionActions,
  sectionSubtitle,
  sectionTitle,
  statusGroup,
  statusPill,
  dialogForm,
  tableCell,
  tableHeaderCell,
  textAreaStyle,
  textInputStyle,
  totalsGrid,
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
  onVoidInvoice?: (id: string, ifMatch: string) => void;
  /** Puts an issued or void invoice back to draft (a void one takes its work entries back). */
  onRestoreInvoice?: (id: string, ifMatch: string) => void;
  onSyncInvoiceToTax?: (id: string, ifMatch: string) => void;
  onUpdateSettings?: (payload: UpdateInvoicingSettingsRequest, ifMatch: string | null) => void;
  /** The clock the "Mark as paid" dialog reads today in London from as it opens. */
  now?: () => Date;
  /** Plain en-GB action error (412 conflict or 409/400 refusal) shown above the tabs. */
  actionError?: string | null;
  /** One quiet notice under the figures, such as the Making Tax Digital notice (E28). */
  notice?: ReactNode;
}

const STATUS_LABELS: Record<InvoiceDto["status"], string> = {
  draft: "Draft",
  issued: "Issued",
  paid: "Paid",
  void: "Void",
};

const countFormat = new Intl.NumberFormat("en-GB");

/** The selection stopped at the contract's limit (the number comes from the engine). */
const selectionFullLine = (max: number) =>
  `A draft invoice takes up to ${countFormat.format(max)} entries. Clear one to select another.`;

function formatDisplayDate(iso: string): string {
  return formatDate(iso, { placeholder: iso });
}

function formatMetaPart(part: InvoiceMetaPart): string {
  switch (part.kind) {
    case "issued":
      return `Issued ${formatDisplayDate(part.date)}`;
    case "due":
      return `Due ${formatDisplayDate(part.date)}`;
    case "tax-year":
      return `Tax year ${part.taxYear}`;
    case "paid":
      return `Paid ${formatDisplayDate(part.date)}`;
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

/** The line under To when the range runs backwards (the list would show nothing). */
const REVERSED_RANGE_LINE = "The to date must be on or after the from date.";

/** The client filter, as on the list and in Create invoice: every client, each one, or none. */
const ClientFilterField: FC<{
  id: string;
  value: string;
  choices: WorkLogClientChoices;
  onChange: (next: string) => void;
}> = ({ id, value, choices, onChange }) => (
  <div className={fieldGroup()}>
    <label className={fieldLabel()} htmlFor={id}>
      Client
    </label>
    <Select id={id} data-testid={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value={WORK_LOG_ALL_CLIENTS}>All clients</option>
      {choices.clients.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
      {choices.hasNoClient ? <option value={WORK_LOG_NO_CLIENT}>No client set</option> : null}
    </Select>
  </div>
);

/**
 * The date worked range, from and to, both kept; an empty one is open. A range that runs
 * backwards says so under To rather than leaving an empty list unexplained.
 */
const DateRangeFields: FC<DateRangeFieldsProps> = ({ idPrefix, from, onFrom, to, onTo }) => {
  // ISO dates compare as text.
  const reversed = from !== "" && to !== "" && from > to;
  const errorId = `${idPrefix}-to-error`;
  return (
    <fieldset className={dateRangeFieldset()}>
      <legend className={fieldLabel()}>Date worked</legend>
      <div className={fieldGroup()}>
        <label className={fieldLabel()} htmlFor={`${idPrefix}-from`}>
          From
        </label>
        <input
          id={`${idPrefix}-from`}
          data-testid={`${idPrefix}-from`}
          type="date"
          className={textInputStyle()}
          value={from}
          max={to || undefined}
          onChange={(e) => onFrom(e.target.value)}
        />
      </div>
      <div className={fieldGroup()}>
        <label className={fieldLabel()} htmlFor={`${idPrefix}-to`}>
          To
        </label>
        <input
          id={`${idPrefix}-to`}
          data-testid={`${idPrefix}-to`}
          type="date"
          className={textInputStyle()}
          value={to}
          min={from || undefined}
          aria-invalid={reversed || undefined}
          aria-describedby={reversed ? errorId : undefined}
          onChange={(e) => onTo(e.target.value)}
        />
        {reversed ? (
          <span id={errorId} data-testid={errorId} role="alert" className={fieldError()}>
            {REVERSED_RANGE_LINE}
          </span>
        ) : null}
      </div>
    </fieldset>
  );
};

/** A named client filter's name, for the invoice's client name; empty for all or none. */
const namedClient = (value: string) =>
  value === WORK_LOG_ALL_CLIENTS || value === WORK_LOG_NO_CLIENT ? "" : value;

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
  onVoidInvoice,
  onRestoreInvoice,
  onSyncInvoiceToTax,
  onUpdateSettings,
  now = () => new Date(),
  actionError,
  notice,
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

  // Work log add form state
  const initialWorkLogDefaults = defaultWorkLogFormValues(settings);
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
  const [newClientName, setNewClientName] = useState<string>("");
  const [newClientEmail, setNewClientEmail] = useState<string>("");
  const [newClientAddress, setNewClientAddress] = useState<string>("");
  const [newIssueDate, setNewIssueDate] = useState<string>(todayIso);
  // The invoice the "Mark as paid" dialog asks about; kept while the dialog closes.
  const [markPaidTarget, setMarkPaidTarget] = useState<InvoiceDto | null>(null);
  const [markPaidOpen, setMarkPaidOpen] = useState(false);
  // Today in London, read as the dialog opens (not at page load): a page left open past midnight
  // still offers the new day. The dialog's default and latest paid date.
  const [markPaidToday, setMarkPaidToday] = useState<string>(todayIso);
  const [newVatRateText, setNewVatRateText] = useState<string>("");
  const [newNotes, setNewNotes] = useState<string>("");
  const [createInvoiceErrors, setCreateInvoiceErrors] = useState<InvoiceFieldErrors>({});

  // Draft invoice edit state
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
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
  const pickClientChoices = useMemo(
    () => listWorkLogClients(filterWorkLogEntries(workLogs, "unbilled", "")),
    [workLogs],
  );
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

  const printingInvoiceModel = useMemo(() => {
    const printingInvoice = printingInvoiceId
      ? (invoices.find((inv) => inv.id === printingInvoiceId) ?? null)
      : null;
    return printingInvoice ? buildInvoicePrintModel(printingInvoice, settings) : null;
  }, [invoices, printingInvoiceId, settings]);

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

  useEffect(() => {
    if (printingInvoiceId && typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, [printingInvoiceId]);

  const handleOpenPrintView = (invoiceId: string) => {
    setPrintingInvoiceId(invoiceId);
  };

  // The engine stops the selection at the contract's limit; a ticked entry can still be cleared.
  const handleToggleSelectEntry = (entryId: string) => {
    setSelectedEntryIds(toggleWorkLogSelection(liveSelectedIds, entryId));
  };

  /**
   * Sets the dialog's client filter. While the client name was filled from it (or is still empty),
   * the name follows the filter; a name the person typed is never overwritten.
   */
  const handlePickClient = (next: string) => {
    setPickClient(next);
    if (!clientNameAutoFilled && newClientName.trim() !== "") {
      return;
    }
    const name = namedClient(workLogClientFilterValue(next, pickClientChoices));
    setNewClientName(name);
    setClientNameAutoFilled(name !== "");
  };

  /** Opens Create invoice narrowed as the list is, with the client filled from it when empty. */
  const handleOpenCreateInvoice = () => {
    handlePickClient(listClient);
    setPickFrom(fromDate);
    setPickTo(toDate);
    setCreateInvoiceErrors({});
    setCreateInvoiceOpen(true);
  };

  /** Cancel, Escape or a submit: the next opening starts with nothing picked and no narrowing. */
  const handleCloseCreateInvoice = () => {
    setCreateInvoiceOpen(false);
    setSelectedEntryIds([]);
    setPickClient(WORK_LOG_ALL_CLIENTS);
    setPickFrom("");
    setPickTo("");
    if (clientNameAutoFilled) {
      setNewClientName("");
      setClientNameAutoFilled(false);
    }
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
    const form = {
      selectedEntryIds: selectedUnbilledEntries.map((entry) => entry.id),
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
    setNewClientName("");
    setClientNameAutoFilled(false);
    setNewClientEmail("");
    setNewClientAddress("");
    setNewVatRateText("");
    setNewNotes("");
    setActiveTab("invoices");
  };

  const handleStartEditInvoice = (invoice: InvoiceDto) => {
    setEditingInvoiceId(invoice.id);
    setEditInvoiceClientName(invoice.clientName);
    setEditInvoiceVatRateText(invoice.vatRatePct !== null ? String(invoice.vatRatePct) : "");
    setEditInvoiceNotes(invoice.notes ?? "");
    setEditInvoiceErrors({});
  };

  const handleSaveEditInvoice = (invoice: InvoiceDto) => {
    const form = {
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
    <div className={dataTableWrapper()}>
      <table className={dataTable()}>
        <thead>
          <tr>
            <th className={tableHeaderCell()} scope="col">
              Date
            </th>
            <th className={tableHeaderCell()} scope="col">
              Description
            </th>
            <th className={tableHeaderCell()} scope="col">
              Client
            </th>
            <th className={tableHeaderCell()} scope="col">
              Hours
            </th>
            <th className={tableHeaderCell()} scope="col">
              Hourly rate
            </th>
            <th className={tableHeaderCell()} scope="col">
              Amount
            </th>
            <th className={tableHeaderCell()} scope="col">
              Status
            </th>
            <th className={tableHeaderCell()} scope="col">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const isBilled = isWorkLogEntryLocked(entry);
            const isEditing = editingEntryId === entry.id;
            return (
              <tr
                key={entry.id}
                id={`work-log-row-${entry.id}`}
                data-testid={`work-log-row-${entry.id}`}
              >
                <td className={tableCell()}>{formatDisplayDate(entry.date)}</td>
                <td className={tableCell()}>
                  {isEditing ? (
                    <div className={fieldGroup()}>
                      <input
                        type="text"
                        aria-label="Edit work description"
                        aria-invalid={editWorkLogErrors.description ? true : undefined}
                        aria-describedby={
                          editWorkLogErrors.description
                            ? `edit-work-log-description-error-${entry.id}`
                            : undefined
                        }
                        className={textInputStyle()}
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
                      <label className={fieldLabel()} htmlFor={`edit-work-log-notes-${entry.id}`}>
                        Extra detail (optional)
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
                  ) : (
                    <>
                      {entry.description}
                      {entry.notes ? (
                        <span
                          className={entryNotesText()}
                          data-testid={`work-log-notes-${entry.id}`}
                        >
                          {entry.notes}
                        </span>
                      ) : null}
                    </>
                  )}
                </td>
                <td className={tableCell()}>{entry.clientName ?? "Not set"}</td>
                <td className={tableCell()}>
                  {isEditing ? (
                    <div className={fieldGroup()}>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Edit hours worked"
                        aria-invalid={editWorkLogErrors.hours ? true : undefined}
                        aria-describedby={
                          editWorkLogErrors.hours
                            ? `edit-work-log-hours-error-${entry.id}`
                            : undefined
                        }
                        className={textInputStyle()}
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
                  ) : (
                    `${formatWorkLogHours(entry.hoursWorked)} hrs`
                  )}
                </td>
                <td className={tableCell()}>
                  {isEditing ? (
                    <div className={fieldGroup()}>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Edit hourly rate"
                        aria-invalid={editWorkLogErrors.rate ? true : undefined}
                        aria-describedby={
                          editWorkLogErrors.rate
                            ? `edit-work-log-rate-error-${entry.id}`
                            : undefined
                        }
                        className={textInputStyle()}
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
                  ) : (
                    money(entry.hourlyRate)
                  )}
                </td>
                <td className={tableCell()}>
                  <span className={numericValue()}>{money(entry.amount)}</span>
                </td>
                <td className={tableCell()}>
                  <span
                    className={statusPill({
                      tone: isBilled ? "issued" : "draft",
                    })}
                  >
                    {isBilled ? "Billed" : "Unbilled"}
                  </span>
                </td>
                <td className={tableCell()}>
                  {isBilled ? (
                    <span className={fieldHelper()}>Locked on invoice</span>
                  ) : isEditing ? (
                    <div className={buttonGroup()}>
                      <button
                        type="button"
                        className={primaryButton()}
                        onClick={() => handleSaveEditWorkLog(entry)}
                      >
                        Save entry
                      </button>
                      <button
                        type="button"
                        className={secondaryButton()}
                        onClick={() => {
                          setEditingEntryId(null);
                          setEditWorkLogErrors({});
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className={buttonGroup()}>
                      <IconButton
                        id={`edit-work-log-${entry.id}`}
                        data-testid={`edit-work-log-${entry.id}`}
                        label={`Edit ${entry.description}`}
                        size="sm"
                        onClick={() => handleStartEditWorkLog(entry)}
                      >
                        <Icon icon={Pencil} size="sm" />
                      </IconButton>
                      <IconButton
                        id={`delete-work-log-${entry.id}`}
                        data-testid={`delete-work-log-${entry.id}`}
                        label={`Delete ${entry.description}`}
                        size="sm"
                        variant="dangerSubtle"
                        disabled={isSubmitting}
                        onClick={() => setDeleteEntryTarget(entry)}
                      >
                        <Icon icon={Trash2} size="sm" />
                      </IconButton>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const createInvoiceDialog = (
    <Dialog
      id="create-invoice-dialog"
      open={createInvoiceOpen}
      onOpenChange={(next) => (next ? setCreateInvoiceOpen(true) : handleCloseCreateInvoice())}
      title={`Create invoice ${nextInvoiceNumberPreview}`}
      description="Choose the unbilled work to bill, then enter the client details. It is saved as a draft you can still change."
      size="lg"
    >
      <form
        className={dialogForm()}
        id="create-draft-invoice-form"
        data-testid="create-draft-invoice-form"
        noValidate
        onSubmit={handleCreateInvoiceSubmit}
      >
        <fieldset className={pickerToolbar()}>
          <legend className={fieldLabel()}>Work to bill</legend>
          <div className={filterBar()}>
            <ClientFilterField
              id="invoice-pick-client"
              value={effectivePickClient}
              choices={pickClientChoices}
              onChange={handlePickClient}
            />
            <DateRangeFields
              idPrefix="invoice-pick"
              from={pickFrom}
              onFrom={setPickFrom}
              to={pickTo}
              onTo={setPickTo}
            />
          </div>
          <Checkbox
            id="select-all-shown"
            data-testid="select-all-shown"
            checked={shownSelection === "all"}
            indeterminate={shownSelection === "some"}
            disabled={pickerIds.length === 0}
            label={`Select all shown (${pickerIds.length})`}
            onChange={() =>
              setSelectedEntryIds(toggleAllShownWorkLogSelection(liveSelectedIds, pickerIds))
            }
          />
          {pickerEntries.length === 0 ? (
            <div className={emptyBox()}>No unbilled work log entries match these filters.</div>
          ) : (
            <ul className={pickerList()} aria-label="Unbilled work log entries">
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
                      hint={[
                        formatDisplayDate(entry.date),
                        entry.clientName?.trim() || "No client set",
                        `${formatWorkLogHours(entry.hoursWorked)} hrs`,
                        money(entry.amount),
                      ].join(" · ")}
                      onChange={() => handleToggleSelectEntry(entry.id)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <p
            className={fieldHelper()}
            aria-live="polite"
            id="invoice-pick-count"
            data-testid="invoice-pick-count"
          >
            {selectedUnbilledEntries.length} selected (
            {formatWorkLogHours(draftPreviewTotals.totalHours)} hrs)
          </p>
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
            id="invoice-client-name"
            label="Client name"
            error={createInvoiceErrors.clientName}
            required
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="invoice-client-name"
                type="text"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                placeholder="Client company name"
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
            label="Client email (optional)"
            error={createInvoiceErrors.clientEmail}
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="invoice-client-email"
                type="email"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                placeholder="accounts@client.example"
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

          <div className={fieldGroup()}>
            <label className={fieldLabel()} htmlFor="invoice-issue-date">
              Issue date
            </label>
            <input
              id="invoice-issue-date"
              data-testid="invoice-issue-date"
              type="date"
              className={textInputStyle()}
              value={newIssueDate}
              onChange={(e) => setNewIssueDate(e.target.value)}
              required
            />
          </div>

          <FormField
            id="invoice-client-address"
            label="Client address (optional)"
            error={createInvoiceErrors.clientAddress}
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="invoice-client-address"
                type="text"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                placeholder="Client street address and postcode"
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
            label="VAT rate (%)"
            hint="Leave empty for no VAT."
            error={createInvoiceErrors.vatRate}
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="invoice-vat-rate"
                type="text"
                inputMode="decimal"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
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
            label="Payment notes (optional)"
            error={createInvoiceErrors.notes}
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="invoice-notes"
                type="text"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                placeholder="Payment terms and bank reference"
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

        <div className={totalsGrid()} id="draft-invoice-totals" data-testid="draft-invoice-totals">
          <div>
            <div className={fieldHelper()}>Subtotal</div>
            <div className={numericValue()}>{money(draftPreviewTotals.subtotal)}</div>
          </div>
          {shouldShowDraftVatRow(draftPreviewTotals) ? (
            <>
              <div>
                <div className={fieldHelper()}>VAT number</div>
                <div className={numericValue()}>{settings.vatNumber ?? "Not set"}</div>
              </div>
              <div>
                <div className={fieldHelper()}>VAT ({draftPreviewTotals.vatRatePct}%)</div>
                <div className={numericValue()}>{money(draftPreviewTotals.vatAmount)}</div>
              </div>
            </>
          ) : null}
          <div>
            <div className={fieldHelper()}>Total</div>
            <div className={numericValue()}>{money(draftPreviewTotals.total)}</div>
          </div>
        </div>

        <div className={actionRow()}>
          <span className={fieldHelper()}>
            Payment terms: {settings.defaultPaymentTermsDays} days
          </span>
          <div className={buttonGroup()}>
            <button type="button" className={secondaryButton()} onClick={handleCloseCreateInvoice}>
              Cancel
            </button>
            <button
              type="submit"
              id="create-draft-invoice-btn"
              data-testid="create-draft-invoice-btn"
              className={primaryButton()}
              disabled={selectedUnbilledEntries.length === 0 || isSubmitting}
            >
              Create draft invoice
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );

  const logWorkDialog = (
    <Dialog
      id="log-work-dialog"
      open={logWorkOpen}
      onOpenChange={handleLogWorkOpenChange}
      initialFocus={() => workDescriptionRef.current}
      title="Log billable work"
      description="Record self-employed hours and calculate the line amount at your hourly rate."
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
          <FormField id="work-log-date" label="Date worked" error={addWorkLogErrors.date} required>
            {(field) => (
              <input
                id={field.id}
                data-testid="work-log-date"
                type="date"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                value={entryDate}
                onChange={(e) => {
                  setEntryDate(e.target.value);
                  if (addWorkLogErrors.date) {
                    setAddWorkLogErrors((prev) => ({
                      ...prev,
                      date: undefined,
                    }));
                  }
                }}
                required={field.required}
              />
            )}
          </FormField>

          <FormField
            id="work-log-description"
            label="Work description"
            error={addWorkLogErrors.description}
            required
          >
            {(field) => (
              <input
                ref={workDescriptionRef}
                id={field.id}
                data-testid="work-log-description"
                type="text"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                placeholder="Design review or development sprint"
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
            label="Client name (optional)"
            error={addWorkLogErrors.clientName}
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="work-log-client"
                type="text"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
                placeholder="Client company name"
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
            label="Hours worked"
            error={addWorkLogErrors.hours}
            required
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="work-log-hours"
                type="text"
                inputMode="decimal"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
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
            label="Hourly rate (£)"
            hint={
              settings.defaultHourlyRate !== null
                ? `Default rate: ${money(settings.defaultHourlyRate)} per hour.`
                : "Default rate: Not set."
            }
            error={addWorkLogErrors.rate}
            required
          >
            {(field) => (
              <input
                id={field.id}
                data-testid="work-log-rate"
                type="text"
                inputMode="decimal"
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className={textInputStyle()}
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
            label="Extra detail (optional)"
            hint="For your own records. Invoices show the work description only."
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

        <div className={actionRow()}>
          <div className={buttonGroup()}>
            <span className={numericValue()} id="live-entry-amount" data-testid="live-entry-amount">
              Line amount: {liveEntryAmount !== null ? money(liveEntryAmount) : "Not set"}
            </span>
            <span className={fieldHelper()}>Income source: Self-employed</span>
          </div>
          <div className={buttonGroup()}>
            <button
              type="button"
              className={secondaryButton()}
              onClick={() => handleLogWorkOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              id="submit-work-log-btn"
              data-testid="submit-work-log-btn"
              className={primaryButton()}
              disabled={isSubmitting}
            >
              Add work entry
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );

  const workLogPanel = (
    <div className={workspaceStack()}>
      {logWorkDialog}
      {createInvoiceDialog}
      <section className={sectionCard()} aria-label="Recorded work log entries">
        <div className={sectionHeaderRow()}>
          <h2 className={sectionTitle()}>Recorded work log entries</h2>
          <div className={sectionActions()}>
            <button
              type="button"
              id="log-work-btn"
              data-testid="log-work-btn"
              className={primaryButton()}
              disabled={isSubmitting}
              onClick={() => handleLogWorkOpenChange(true)}
            >
              <Icon icon={Plus} size="sm" />
              Log work
            </button>
            <button
              type="button"
              id="create-invoice-btn"
              data-testid="create-invoice-btn"
              className={secondaryButton()}
              disabled={savedPage.kpis.unbilledEntryCount === 0 || isSubmitting}
              onClick={handleOpenCreateInvoice}
            >
              Create invoice
            </button>
            <button
              type="button"
              id="export-work-logs-csv-btn"
              data-testid="export-work-logs-csv-btn"
              className={secondaryButton()}
              disabled={filteredWorkLogs.length === 0}
              onClick={handleExportWorkLogsCsv}
            >
              Export work log CSV
            </button>
          </div>
        </div>
        <div className={filterBar()}>
          <div className={fieldGroup()}>
            <label className={fieldLabel()} htmlFor="work-log-filter-status">
              Filter entries
            </label>
            <Select
              id="work-log-filter-status"
              data-testid="work-log-filter-status"
              value={billedFilter}
              onChange={(e) => {
                const filter = oneOf(WORK_LOG_BILLED_FILTERS, e.target.value);
                if (filter) {
                  setBilledFilter(filter);
                }
              }}
            >
              <option value="all">All entries</option>
              <option value="unbilled">Unbilled entries</option>
              <option value="billed">Billed entries</option>
            </Select>
          </div>

          <div className={fieldGroup()}>
            <label className={fieldLabel()} htmlFor="work-log-search">
              Search description or client
            </label>
            <input
              id="work-log-search"
              data-testid="work-log-search"
              type="text"
              className={textInputStyle()}
              placeholder="Filter by keyword"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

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

        {workLogSplit.totalCount === 0 ? (
          <div className={emptyBox()}>
            {workLogs.length === 0
              ? "No work logged yet. Add your first billable entry with Log work."
              : "No work log entries match these filters."}
          </div>
        ) : workLogSplit.hasOverflow ? (
          <>
            {renderWorkLogRows(workLogSplit.visible)}
            <CollapsibleDrawer
              title={`Show all ${workLogSplit.totalCount} work log entries`}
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
          <h2 className={sectionTitle()}>Invoices</h2>
          <p className={sectionSubtitle()}>
            Manage draft invoices, issue finalised bills, and record client payments.
          </p>
        </div>
        <button
          type="button"
          id="export-invoices-csv-btn"
          data-testid="export-invoices-csv-btn"
          className={secondaryButton()}
          disabled={invoices.length === 0}
          onClick={handleExportInvoicesCsv}
        >
          Export invoices CSV
        </button>
      </div>

      {savedPage.invoiceCount === 0 ? (
        <div className={emptyBox()}>
          No invoices created yet. Use Create invoice in the Work log tab to bill your unbilled
          work.
        </div>
      ) : (
        <div className={invoiceCardList()}>
          {savedPage.invoices.map(({ invoice, metaParts, notes, actions, showVat }) => {
            const isEditing = editingInvoiceId === invoice.id;
            const invoiceIfMatch = etagFor(invoice.updatedAt);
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
                      {invoice.invoiceNumber}: {invoice.clientName}
                    </div>
                    <div className={fieldHelper()}>{metaParts.map(formatMetaPart).join(" · ")}</div>
                  </div>
                  <div className={statusGroup()}>
                    <span className={statusPill({ tone: invoice.status })}>
                      {STATUS_LABELS[invoice.status]}
                    </span>
                    {actions.canRestoreDraft ? (
                      <IconButton
                        id={`restore-invoice-${invoice.id}`}
                        data-testid={`restore-invoice-${invoice.id}`}
                        label={`Restore ${invoice.invoiceNumber} to draft`}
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
                      Hours ({invoice.lineCount} {invoice.lineCount === 1 ? "item" : "items"})
                    </div>
                    <div className={numericValue()}>
                      {formatWorkLogHours(invoice.totalHours)} hrs
                    </div>
                  </div>
                  <div>
                    <div className={fieldHelper()}>Subtotal</div>
                    <div className={numericValue()}>{money(invoice.subtotal)}</div>
                  </div>
                  {showVat ? (
                    <>
                      <div>
                        <div className={fieldHelper()}>
                          VAT ({invoice.vatRatePct}%)
                          {settings.vatNumber ? ` · ${settings.vatNumber}` : ""}
                        </div>
                        <div className={numericValue()}>{money(invoice.vatAmount)}</div>
                      </div>
                      <div>
                        <div className={fieldHelper()}>Total with VAT</div>
                        <div className={numericValue()}>{money(invoice.total)}</div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <div className={fieldHelper()}>Total</div>
                      <div className={numericValue()}>{money(invoice.total)}</div>
                    </div>
                  )}
                </div>

                {isEditing && actions.canEditDraft ? (
                  <div className={formGrid()}>
                    <FormField
                      id={`edit-invoice-client-${invoice.id}`}
                      label="Client name"
                      error={editInvoiceErrors.clientName}
                    >
                      {(field) => (
                        <input
                          id={field.id}
                          data-testid={`edit-invoice-client-${invoice.id}`}
                          type="text"
                          aria-invalid={field.invalid || undefined}
                          aria-describedby={field.describedBy}
                          className={textInputStyle()}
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
                      label="VAT rate (%)"
                      hint="Leave empty for no VAT."
                      error={editInvoiceErrors.vatRate}
                    >
                      {(field) => (
                        <input
                          id={field.id}
                          data-testid={`edit-invoice-vat-${invoice.id}`}
                          type="text"
                          inputMode="decimal"
                          aria-invalid={field.invalid || undefined}
                          aria-describedby={field.describedBy}
                          className={textInputStyle()}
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
                      label="Notes"
                      error={editInvoiceErrors.notes}
                    >
                      {(field) => (
                        <input
                          id={field.id}
                          data-testid={`edit-invoice-notes-${invoice.id}`}
                          type="text"
                          aria-invalid={field.invalid || undefined}
                          aria-describedby={field.describedBy}
                          className={textInputStyle()}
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

                <div className={actionRow()}>
                  <span className={fieldHelper()}>
                    {notes.hasNotes ? `Notes: ${notes.text}` : "No payment notes added."}
                  </span>
                  <div className={buttonGroup()}>
                    {actions.canEditDraft ? (
                      isEditing ? (
                        <>
                          <button
                            type="button"
                            className={primaryButton()}
                            onClick={() => handleSaveEditInvoice(invoice)}
                          >
                            Save draft changes
                          </button>
                          <button
                            type="button"
                            className={secondaryButton()}
                            onClick={() => {
                              setEditingInvoiceId(null);
                              setEditInvoiceErrors({});
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={secondaryButton()}
                          onClick={() => handleStartEditInvoice(invoice)}
                        >
                          Edit draft
                        </button>
                      )
                    ) : null}
                    {actions.canIssue ? (
                      <button
                        type="button"
                        id={`issue-invoice-${invoice.id}`}
                        data-testid={`issue-invoice-${invoice.id}`}
                        className={primaryButton()}
                        onClick={() => onIssueInvoice?.(invoice.id, invoiceIfMatch)}
                      >
                        Issue invoice
                      </button>
                    ) : null}
                    {actions.canMarkPaid ? (
                      <button
                        type="button"
                        id={`mark-paid-${invoice.id}`}
                        data-testid={`mark-paid-${invoice.id}`}
                        className={primaryButton()}
                        disabled={isSubmitting}
                        onClick={() => {
                          setMarkPaidTarget(invoice);
                          setMarkPaidToday(londonDate(now()));
                          setMarkPaidOpen(true);
                        }}
                      >
                        Mark as paid
                      </button>
                    ) : null}
                    {actions.canVoid ? (
                      <button
                        type="button"
                        id={actions.canMarkPaid ? `void-invoice-${invoice.id}` : undefined}
                        data-testid={actions.canMarkPaid ? `void-invoice-${invoice.id}` : undefined}
                        className={secondaryButton()}
                        onClick={() => onVoidInvoice?.(invoice.id, invoiceIfMatch)}
                      >
                        Void invoice
                      </button>
                    ) : null}
                    {actions.canDeleteDraft ? (
                      <button
                        type="button"
                        className={secondaryButton()}
                        onClick={() => onDeleteInvoice?.(invoice.id)}
                      >
                        Delete draft
                      </button>
                    ) : null}

                    {invoice.status === "paid" ? (
                      actions.isSyncedToTax ? (
                        <>
                          <span
                            id={`synced-badge-${invoice.id}`}
                            data-testid={`synced-badge-${invoice.id}`}
                            className={statusPill({ tone: "paid" })}
                          >
                            Added to Self Assessment
                          </span>
                          <a
                            id={`view-self-assessment-${invoice.id}`}
                            data-testid={`view-self-assessment-${invoice.id}`}
                            href="/app/self-assessment"
                            className={secondaryButton()}
                          >
                            View in Self Assessment
                          </a>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            id={`sync-to-tax-${invoice.id}`}
                            data-testid={`sync-to-tax-${invoice.id}`}
                            className={primaryButton()}
                            disabled={isSubmitting}
                            onClick={() => onSyncInvoiceToTax?.(invoice.id, invoiceIfMatch)}
                          >
                            Add to Self Assessment
                          </button>
                          <span className={fieldHelper()}>
                            Adds the subtotal before VAT to Self Assessment as one-off self-employed
                            income.
                          </span>
                        </>
                      )
                    ) : null}

                    {actions.canPrint ? (
                      <button
                        type="button"
                        id={`print-invoice-${invoice.id}`}
                        data-testid={`print-invoice-${invoice.id}`}
                        className={secondaryButton()}
                        onClick={() => handleOpenPrintView(invoice.id)}
                      >
                        Print / Save as PDF
                      </button>
                    ) : null}
                  </div>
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
          <h2 className={sectionTitle()}>Invoicing settings</h2>
          <p className={sectionSubtitle()}>
            Set your default hourly rate, business details, VAT number, and invoice numbering.
          </p>
        </div>
      </div>

      <div className={formGrid()}>
        <FormField
          id="settings-default-rate"
          label="Default hourly rate (£)"
          error={settingsErrors.defaultHourlyRate}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-default-rate"
              type="text"
              inputMode="decimal"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="Business name"
          error={settingsErrors.businessName}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-business-name"
              type="text"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="Business email"
          error={settingsErrors.businessEmail}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-business-email"
              type="email"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="Business address"
          error={settingsErrors.businessAddress}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-business-address"
              type="text"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="VAT number (optional)"
          error={settingsErrors.vatNumber}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-vat-number"
              type="text"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="Invoice prefix"
          error={settingsErrors.invoicePrefix}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-invoice-prefix"
              type="text"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="Next invoice number"
          error={settingsErrors.nextInvoiceSequence}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-next-sequence"
              type="text"
              inputMode="numeric"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
          label="Default payment terms (days)"
          error={settingsErrors.defaultPaymentTermsDays}
        >
          {(field) => (
            <input
              id={field.id}
              data-testid="settings-payment-terms"
              type="text"
              inputMode="numeric"
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className={textInputStyle()}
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
        <span className={fieldHelper()}>
          Next invoice will be formatted as {nextInvoiceNumberPreview}.
        </span>
        <button
          type="submit"
          id="save-invoicing-settings-btn"
          data-testid="save-invoicing-settings-btn"
          className={primaryButton()}
          disabled={isSubmitting}
        >
          Save invoicing settings
        </button>
      </div>
    </form>
  );

  return (
    <PageBody>
      {printingInvoiceModel ? (
        <section
          id="invoice-print-sheet"
          data-testid="invoice-print-sheet"
          aria-label={`Printable invoice ${printingInvoiceModel.invoiceNumber}`}
          className={printSheet()}
        >
          <div className={`${sectionHeaderRow()} ${printHide()}`}>
            <span className={sectionSubtitle()}>Print preview</span>
            <div className={buttonGroup()}>
              <button
                type="button"
                className={primaryButton()}
                onClick={() => {
                  if (typeof window !== "undefined" && typeof window.print === "function") {
                    window.print();
                  }
                }}
              >
                Print now
              </button>
              <button
                type="button"
                id="close-print-sheet-btn"
                data-testid="close-print-sheet-btn"
                className={secondaryButton()}
                onClick={() => setPrintingInvoiceId(null)}
              >
                Close print view
              </button>
            </div>
          </div>

          <div className={printColumns()}>
            <div>
              <h2 className={sectionTitle()}>{printingInvoiceModel.businessName}</h2>
              {printingInvoiceModel.businessAddress ? (
                <div className={fieldHelper()}>{printingInvoiceModel.businessAddress}</div>
              ) : null}
              {printingInvoiceModel.businessEmail ? (
                <div className={fieldHelper()}>{printingInvoiceModel.businessEmail}</div>
              ) : null}
              {printingInvoiceModel.vatNumber ? (
                <div className={fieldHelper()}>VAT number: {printingInvoiceModel.vatNumber}</div>
              ) : null}
            </div>

            <div>
              <div className={sectionTitle()}>Invoice {printingInvoiceModel.invoiceNumber}</div>
              <div className={fieldHelper()}>
                Status: {STATUS_LABELS[printingInvoiceModel.status]}
              </div>
              <div className={fieldHelper()}>
                Issue date: {formatDisplayDate(printingInvoiceModel.issueDate)}
              </div>
              <div className={fieldHelper()}>
                Due date: {formatDisplayDate(printingInvoiceModel.dueDate)}
              </div>
              {printingInvoiceModel.paidDate ? (
                <div className={fieldHelper()}>
                  Paid date: {formatDisplayDate(printingInvoiceModel.paidDate)}
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <div className={fieldLabel()}>Bill to</div>
            <div className={sectionTitle()}>{printingInvoiceModel.clientName}</div>
            {printingInvoiceModel.clientEmail ? (
              <div className={fieldHelper()}>{printingInvoiceModel.clientEmail}</div>
            ) : null}
            {printingInvoiceModel.clientAddress ? (
              <div className={fieldHelper()}>{printingInvoiceModel.clientAddress}</div>
            ) : null}
          </div>

          <div className={dataTableWrapper()}>
            <table className={dataTable()}>
              <thead>
                <tr>
                  <th className={tableHeaderCell()}>Date</th>
                  <th className={tableHeaderCell()}>Description</th>
                  <th className={tableHeaderCell()}>Hours</th>
                  <th className={tableHeaderCell()}>Rate</th>
                  <th className={tableHeaderCell()}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {printingInvoiceModel.lines.map((line) => (
                  <tr key={line.id}>
                    <td className={tableCell()}>{formatDisplayDate(line.date)}</td>
                    <td className={tableCell()}>{line.description}</td>
                    <td className={tableCell()}>{line.hoursFormatted}</td>
                    <td className={tableCell()}>{money(line.hourlyRate)}</td>
                    <td className={tableCell()}>{money(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={printTotalsBox()}>
            <div className={printTotalRow()}>
              <span>Subtotal</span>
              <span className={numericValue()}>{money(printingInvoiceModel.subtotal)}</span>
            </div>
            {printingInvoiceModel.showVat ? (
              <div className={printTotalRow()}>
                <span>VAT ({printingInvoiceModel.vatRatePct}%)</span>
                <span className={numericValue()}>{money(printingInvoiceModel.vatAmount)}</span>
              </div>
            ) : null}
            <div className={printTotalRow()}>
              <strong>Total</strong>
              <strong className={numericValue()}>{money(printingInvoiceModel.total)}</strong>
            </div>
          </div>

          {printingInvoiceModel.notes ? (
            <div className={fieldHelper()}>Payment notes: {printingInvoiceModel.notes}</div>
          ) : null}
        </section>
      ) : null}

      <div
        className={`${workspaceStack()} ${printingInvoiceModel ? printHide() : ""}`}
        id="invoicing-workspace"
        data-testid="invoicing-workspace"
      >
        <PageHeader
          title="Work log and invoicing"
          subtitle="Log self-employed hours, build numbered invoices, and track payments by UK tax year."
        />

        <KpiStrip columns={4}>
          {savedPage.kpiItems.map((item) => {
            switch (item.key) {
              case "unbilled-hours":
                return (
                  <KpiCard
                    key={item.key}
                    label="Unbilled hours"
                    value={`${item.hoursFormatted} hrs`}
                    subtext={`${item.entryCount} unbilled entries`}
                  />
                );
              case "unbilled-amount":
                return (
                  <KpiCard
                    key={item.key}
                    label="Unbilled amount"
                    value={money(item.amount)}
                    subtext="Ready to add to a draft invoice"
                  />
                );
              case "outstanding-invoices":
                return (
                  <KpiCard
                    key={item.key}
                    label="Outstanding invoices"
                    value={money(item.amount)}
                    subtext={`${item.issuedCount} issued`}
                  />
                );
              case "paid-in-tax-year":
                return (
                  <KpiCard
                    key={item.key}
                    label={`Paid in ${item.taxYear}`}
                    value={money(item.amount)}
                    subtext={`${money(item.subtotal)} before VAT across ${item.paidCount} paid`}
                  />
                );
              default: {
                const exhaustive: never = item;
                return exhaustive;
              }
            }
          })}
        </KpiStrip>

        {notice}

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
          title={`Delete ${deleteEntryTarget?.description.trim() || "this work entry"}?`}
          description="It will be removed from your work log. This cannot be undone."
          confirmLabel="Delete work entry"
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

        <MarkPaidDialog
          open={markPaidOpen}
          invoice={markPaidTarget}
          todayIso={markPaidToday}
          onCancel={() => setMarkPaidOpen(false)}
          onConfirm={(paidDate, addToSelfAssessment) => {
            if (markPaidTarget) {
              onMarkInvoicePaid?.(
                markPaidTarget.id,
                { paidDate, addToSelfAssessment },
                etagFor(markPaidTarget.updatedAt),
              );
            }
            setMarkPaidOpen(false);
          }}
        />

        <Tabs
          aria-label="Invoicing sections"
          items={[
            { value: "work-log", label: "Work log" },
            {
              value: "invoices",
              label: `Invoices (${savedPage.invoiceCount})`,
            },
            { value: "settings", label: "Invoicing settings" },
          ]}
          value={activeTab}
          onValueChange={setActiveTab}
          panels={{
            "work-log": workLogPanel,
            invoices: invoicesPanel,
            settings: settingsPanel,
          }}
        />
      </div>
    </PageBody>
  );
};

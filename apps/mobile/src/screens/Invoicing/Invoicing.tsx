import {
  deleteDraftTitle,
  deleteWorkLogTitle,
  DRAFT_INVOICE_FORM,
  hoursText,
  INVOICE_ACTIONS,
  INVOICING_EXPORT,
  INVOICING_PAGE,
  INVOICING_SECTIONS,
  INVOICING_SETTINGS_FORM,
  INVOICING_STRIP,
  invoicesSectionLabel,
  MARK_UNPAID,
  markUnpaidRecordRemoved,
  markUnpaidTitle,
  issuedCountCaption,
  unbilledAmountCaption,
  paidInTaxYearCaption,
  paidInTaxYearLabel,
  unbilledEntriesCaption,
  voidInvoiceTitle,
  WORK_LOG_FORM,
} from "@flump/copy/invoicing";
import { mtdNoticeCopy } from "@flump/copy/selfAssessment";
import { selectPaidInvoiceBars } from "@flump/finance-engine/bar-history";
import {
  buildInvoicesCsvExport,
  buildWorkLogsCsvExport,
  defaultWorkLogFormValues,
  invoicingMoneyFractionDigits,
  isWorkLogEntryLocked,
  WORK_TIMER_COPY,
} from "@flump/finance-engine/invoicing";
import type {
  CreateInvoicePayload,
  CreateWorkLogPayload,
  InvoicePrintOptions,
  InvoicingKpiItem,
  UpdateInvoicePayload,
  UpdateInvoicingSettingsPayload,
  UpdateWorkLogPayload,
} from "@flump/finance-engine/invoicing";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import { formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { AccessibilityInfo, Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { DraftInvoiceForm } from "../../components/DraftInvoiceForm/DraftInvoiceForm";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HistoryBars } from "../../components/HistoryBars/HistoryBars";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { InvoiceCard } from "../../components/InvoiceCard/InvoiceCard";
import { InvoiceEditForm } from "../../components/InvoiceEditForm/InvoiceEditForm";
import { InvoicePreview } from "../../components/InvoicePreview/InvoicePreview";
import {
  InvoicingSettingsForm,
  settingsFormValues,
} from "../../components/InvoicingSettingsForm/InvoicingSettingsForm";
import type { InvoicingSettingsFormValues } from "../../components/InvoicingSettingsForm/InvoicingSettingsForm";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { MarkPaidForm } from "../../components/MarkPaidForm/MarkPaidForm";
import { formatPounds } from "../../components/Money/Money";
import { MtdNotice } from "../../components/MtdNotice/MtdNotice";
import { OptionList } from "../../components/OptionList/OptionList";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SectionIntro } from "../../components/SectionIntro/SectionIntro";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { SheetWindow } from "../../components/SheetModal/SheetWindow";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { WorkLogEntryForm } from "../../components/WorkLogEntryForm/WorkLogEntryForm";
import { WorkLogList } from "../../components/WorkLogList/WorkLogList";
import { WorkTimerCard } from "../../components/WorkTimerCard/WorkTimerCard";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS, SAVED_FIGURES } from "../../copy/offline";
import { useUkRules } from "../../country/ukRules";
import { isFeatureOn, useFeatures } from "../../data/features";
import {
  useInvoiceWrites,
  useInvoicingSettingsWrites,
  useWorkLogWrites,
} from "../../data/invoicing";
import type { AppInvoice, AppWorkLogEntry, InvoicingWriteResult } from "../../data/invoicing";
import {
  buildInvoicePdfArtifact,
  useCsvShare,
  useInvoicePdfShare,
} from "../../data/invoicingExport";
import type { CsvShareDeps, PdfShareDeps } from "../../data/invoicingExport";
import { useOutboxContext, useWaitingRows } from "../../data/OutboxProvider";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useWorkTimer, useWorkTimerChanges, workTimerRefusal } from "../../data/workTimer";
import { useSectionIntroProfile } from "../../features/intro/useSectionIntroProfile";
import { useInvoicingData } from "../../features/invoicing/useInvoicingData";
import type { InvoicingDataState } from "../../features/invoicing/useInvoicingData";
import { filterWorkLog, NO_WORK_LOG_FILTERS } from "../../features/invoicing/workLogFilters";
import type { WorkLogFilterValues } from "../../features/invoicing/workLogFilters";
import { ShellContext } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Invoicing.styles";

const EDGES = ["right", "bottom", "left"] as const;

type InvoicingSection = "work-log" | "invoices" | "settings";

/** The one open sheet: add or edit a work entry, create a draft invoice, or edit a draft. */
export type InvoicingSheetState =
  | { mode: "add"; requestKey: string }
  | { mode: "edit"; id: string }
  | { mode: "draft-invoice"; requestKey: string }
  | { mode: "edit-invoice"; id: string }
  | null;

/**
 * An invoice action waiting for confirmation (ruling 5): void, delete and "Mark as not paid"
 * through `ConfirmDialog`, "Mark as paid" and "Change paid date" through the sheet that asks for the
 * paid date (S23 follow-ups ruling 2) and holds today in London, the default and latest date, as it was when the sheet opened.
 */
type InvoiceConfirm =
  | { kind: "void"; invoice: AppInvoice }
  | { kind: "delete-draft"; invoice: AppInvoice }
  | { kind: "mark-unpaid"; invoice: AppInvoice }
  | { kind: "mark-paid" | "change-paid-date"; invoice: AppInvoice; today: string };

type InvoiceAction =
  | "issue"
  | "mark-paid"
  | "change-paid-date"
  | "mark-unpaid"
  | "void"
  | "restore-draft"
  | "delete-draft"
  | "sync-to-tax";

const INVOICE_ACTION_LINES: Record<InvoiceAction, { toast: string; failed: string }> = {
  issue: { toast: INVOICE_ACTIONS.issuedToast, failed: INVOICE_ACTIONS.issueFailed },
  "mark-paid": { toast: INVOICE_ACTIONS.paidToast, failed: INVOICE_ACTIONS.markPaidFailed },
  "change-paid-date": {
    toast: INVOICE_ACTIONS.paidDateChangedToast,
    failed: INVOICE_ACTIONS.changePaidDateFailed,
  },
  "mark-unpaid": { toast: INVOICE_ACTIONS.unpaidToast, failed: INVOICE_ACTIONS.markUnpaidFailed },
  void: { toast: INVOICE_ACTIONS.voidedToast, failed: INVOICE_ACTIONS.voidFailed },
  "restore-draft": { toast: INVOICE_ACTIONS.restoredToast, failed: INVOICE_ACTIONS.restoreFailed },
  "delete-draft": { toast: INVOICE_ACTIONS.deletedToast, failed: INVOICE_ACTIONS.deleteFailed },
  "sync-to-tax": { toast: INVOICE_ACTIONS.syncedToast, failed: INVOICE_ACTIONS.syncFailed },
};

interface ToastState {
  message: string;
  count: number;
}

/** The first-visit intro Work log and invoicing shows. */
const INVOICING_INTRO = ["invoicing"] as const;

export interface InvoicingProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** "View in Self Assessment": the app's own Self Assessment page (`flump://page/tax`). */
  onOpenSelfAssessment: () => void;
  /**
   * Home's "Log work" (a fresh value for each press): opens the add sheet on the Work log, as web's
   * `startLogging` focuses its add form. A fresh value also reaches the page kept mounted as a tab.
   */
  logRequest?: string;
  /** Called once a "Log work" request is taken, so the route can drop it from its params. */
  onLogHandled?: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
  /** The CSV exports' files and share sheet; the phone's own when left out (tests inject them). */
  csvShare?: CsvShareDeps;
  /** The invoice PDF's printer, files and share sheet; the phone's own when left out (tests). */
  pdfShare?: PdfShareDeps;
}

type CsvKind = "work-log" | "invoices";

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (live) {
          setReduce(on);
        }
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** The line for a write that did not save; `failed` (outcome unknown) gets the caller's own. */
const writeLine = (result: Exclude<InvoicingWriteResult, "saved">, failedMessage: string) =>
  result === "conflict"
    ? WORK_LOG_FORM.conflict
    : result === "refused"
      ? WORK_LOG_FORM.refused
      : result === "invalid"
        ? WORK_LOG_FORM.invalid
        : failedMessage;

function formatKpiItem(item: InvoicingKpiItem) {
  switch (item.key) {
    case "unbilled-hours":
      return {
        key: item.key,
        label: INVOICING_STRIP.unbilledHours,
        value: null,
        text: hoursText(item.hoursFormatted),
        caption: unbilledEntriesCaption(item.entryCount),
      };
    case "unbilled-amount":
      return {
        key: item.key,
        label: INVOICING_STRIP.unbilledAmount,
        value: null,
        text: formatPounds(item.amount, item.fractionDigits),
        caption: unbilledAmountCaption(
          formatPounds(item.draftAmount, item.draftFractionDigits),
          item.draftCount,
        ),
      };
    case "outstanding-invoices":
      return {
        key: item.key,
        label: INVOICING_STRIP.outstandingInvoices,
        value: null,
        text: formatPounds(item.amount, item.fractionDigits),
        caption: issuedCountCaption(item.issuedCount),
      };
    case "paid-in-tax-year":
      return {
        key: item.key,
        label: paidInTaxYearLabel(item.taxYear),
        value: null,
        text: formatPounds(item.amount, item.fractionDigits),
        caption: paidInTaxYearCaption(
          formatPounds(item.subtotal, item.subtotalFractionDigits),
          item.paidCount,
        ),
      };
  }
}

/**
 * Work log and invoicing screen (E12 S23 PRs B2 and C):
 * - No HeroFigure (ruling 2)
 * - Four-card KPI strip from `buildInvoicingKpiItems`
 * - Soft-failing Making Tax Digital notice
 * - Three sections in a segmented OptionList (Work log, Invoices (n), Settings)
 * - Work log add/edit in a native sheet, delete through ConfirmDialog, filters as web's
 * - Create invoice in a sheet that picks the work to bill; after a save the Invoices section opens
 *   (ruling 12)
 * - Invoices: one card per invoice with the engine's actions for its status; void, delete draft and
 *   "Mark as paid" wait for ConfirmDialog (ruling 5)
 * - Invoicing settings (PR D): web's eight fields, saved with If-Match; typed values are held here,
 *   so they survive a lost connection, a conflict and a change of section
 * - Both CSV exports through the system share sheet (PR D, ruling 4); the work log file holds the
 *   list as filtered, as web
 * - Preview invoice on each card, with Share as PDF in it (S23 follow-ups ruling 3): web's print
 *   sheet as a PDF, made on the phone and handed to the share sheet
 */
export function Invoicing({
  onSignOut,
  marketingOrigin,
  onOpenSelfAssessment,
  logRequest,
  onLogHandled,
  now = () => new Date(),
  csvShare,
  pdfShare,
}: InvoicingProps) {
  const shell = useContext(ShellContext);
  const offline = shell?.offline ?? false;
  // A phone that keeps changes made offline (11 December 2026): a work log add or change is kept
  // here and sent on reconnect. Every other write here still needs the connection.
  const keepsEdits = useOutboxContext() !== null;
  // Held above the offline gate so an open sheet keeps what was typed if the connection drops.
  const [sheet, setSheet] = useState<InvoicingSheetState>(null);
  const [handledLog, setHandledLog] = useState<string | undefined>(undefined);
  // Dropped from the route once taken, so a remount (the tab coming back) never reopens the sheet.
  useEffect(() => {
    if (handledLog !== undefined) {
      onLogHandled?.();
    }
  }, [handledLog, onLogHandled]);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // The confirm dialogs are held here too: a dialog open when the connection drops keeps the page
  // up, so confirming it shows a line instead of closing with nothing said.
  const [deleteTarget, setDeleteTarget] = useState<AppWorkLogEntry | null>(null);
  const [confirm, setConfirm] = useState<InvoiceConfirm | null>(null);
  // Set when a dialog was confirmed offline: the page and its line stay until Flump answers again.
  const [heldOffline, setHeldOffline] = useState(false);
  // What was typed in the settings form since its last save; null shows the saved settings. Held
  // here, above the offline gate, so a lost connection keeps the form and what was typed in it.
  const [settingsDraft, setSettingsDraft] = useState<InvoicingSettingsFormValues | null>(null);
  if (heldOffline && !offline) {
    setHeldOffline(false);
    setActionError((line) => (line === SAVED_FIGURES.changes ? null : line));
  }
  const data = useInvoicingData({ online: !offline, now });
  // The work log list held offline (the sealed cache keeps it) shows, with its add and change.
  const workLogShown = keepsEdits && (data.status === "ready" || data.status === "workLogOnly");
  // Each new "Log work" opens the add sheet once, unless another sheet is open. Offline the page
  // shows Offline with Try again, never a sheet that cannot save or a list that never loads, unless
  // the work log list is shown and so the add is kept here. Adjusted during render (React's pattern
  // for state that follows a prop).
  if (logRequest !== undefined && logRequest !== handledLog) {
    setHandledLog(logRequest);
    if ((!offline || workLogShown) && sheet === null) {
      setSheet({ mode: "add", requestKey: Crypto.randomUUID() });
    }
  }
  // A fresh read that removes, bills or moves on the row open in an edit sheet closes it with a
  // line, adjusted during render (React's pattern for state that follows new data), never mid-save.
  if (sheet?.mode === "edit" && data.status === "ready" && !saving) {
    const editing = data.workLogs.find((entry) => entry.id === sheet.id);
    if (editing === undefined || isWorkLogEntryLocked(editing)) {
      setSheet(null);
      setActionError(
        editing === undefined ? WORK_LOG_FORM.deletedElsewhere : WORK_LOG_FORM.lockedElsewhere,
      );
    }
  }
  if (sheet?.mode === "edit-invoice" && data.status === "ready" && !saving) {
    const editing = data.invoices.find((invoice) => invoice.id === sheet.id);
    if (editing?.status !== "draft") {
      setSheet(null);
      setActionError(
        editing === undefined
          ? INVOICE_ACTIONS.deletedElsewhere
          : INVOICE_ACTIONS.notDraftElsewhere,
      );
    }
  }
  const skeleton = useDelayedLoading(data.status === "loading");
  const intro = useSectionIntroProfile();
  const screenRef = useRef<ScreenHandle>(null);
  const scrollTop = useCallback(() => screenRef.current?.scrollToTop(), []);

  if (
    offline &&
    !workLogShown &&
    sheet === null &&
    confirm === null &&
    deleteTarget === null &&
    settingsDraft === null &&
    !heldOffline
  ) {
    return (
      <Offline
        onRetry={shell?.retry ?? (() => undefined)}
        onSignOut={shell?.signOut ?? onSignOut}
      />
    );
  }
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }

  return (
    <Screen
      edges={EDGES}
      column="wide"
      testID="invoicing"
      ref={screenRef}
      onRefresh={data.status === "ready" ? data.refreshAll : undefined}
    >
      <Text color="secondary">{INVOICING_PAGE.description}</Text>
      {/* The section's first-visit intro (web's); "Log work" opens the add sheet, as Home's does. */}
      {intro.ready && (data.status === "ready" || data.status === "workLogOnly") ? (
        <SectionIntro
          sections={INVOICING_INTRO}
          enabledPages={intro.enabledPages}
          introsSeen={intro.introsSeen}
          onSeen={intro.onSeen}
          onAction={() =>
            setSheet((open) => open ?? { mode: "add", requestKey: Crypto.randomUUID() })
          }
        />
      ) : null}
      {data.status === "error" ? (
        <ErrorState
          heading={INVOICING_PAGE.loadErrorHeading}
          body={
            data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
          }
          retryLabel={CHECK_IN.tryAgain}
          testID="invoicing-error"
          retryTestID="invoicing-retry"
          onRetry={data.retry}
        />
      ) : data.status === "loading" ? (
        skeleton ? (
          <Skeleton label={INVOICING_PAGE.loading} lines={4} testID="invoicing-loading" />
        ) : null
      ) : data.status === "workLogOnly" ? (
        <WorkLogOnly
          savesLater={keepsEdits}
          workLogs={data.workLogs}
          today={data.today}
          sheet={sheet}
          onSheetChange={setSheet}
          saving={saving}
          onSavingChange={setSaving}
          actionError={actionError}
          onActionErrorChange={setActionError}
          onScrollTop={scrollTop}
        />
      ) : (
        <Ready
          data={data}
          offline={offline}
          sheet={sheet}
          onSheetChange={setSheet}
          saving={saving}
          onSavingChange={setSaving}
          actionError={actionError}
          onActionErrorChange={setActionError}
          deleteTarget={deleteTarget}
          onDeleteTargetChange={setDeleteTarget}
          confirm={confirm}
          onConfirmChange={setConfirm}
          onConfirmedOffline={() => setHeldOffline(true)}
          settingsDraft={settingsDraft}
          onSettingsDraftChange={setSettingsDraft}
          csvShare={csvShare}
          pdfShare={pdfShare}
          onOpenSelfAssessment={onOpenSelfAssessment}
          onScrollTop={scrollTop}
          now={now}
        />
      )}
    </Screen>
  );
}

/**
 * Offline with the work log list held but not the invoices or the invoicing settings, which stay
 * off the phone (S23 ruling 6): the list alone, with Log work and Edit kept on this phone to send
 * on reconnect (owner, 11 December 2026). No figures strip, invoices, settings, delete or export:
 * each needs what is not here, or the connection. The default hourly rate is in the settings, so a
 * new entry starts with none.
 */
function WorkLogOnly({
  savesLater,
  workLogs,
  today,
  sheet,
  onSheetChange: setSheet,
  saving,
  onSavingChange: setSaving,
  actionError,
  onActionErrorChange: setActionError,
  onScrollTop,
}: {
  /** The phone keeps changes made offline: without it the list is read only. */
  savesLater: boolean;
  workLogs: ReadonlyArray<AppWorkLogEntry>;
  today: string;
  sheet: InvoicingSheetState;
  onSheetChange: (next: InvoicingSheetState) => void;
  saving: boolean;
  onSavingChange: (next: boolean) => void;
  actionError: string | null;
  onActionErrorChange: (next: string | null) => void;
  onScrollTop: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writes = useWorkLogWrites();
  const notSent = useWaitingRows();
  const reduceMotion = useReduceMotion();
  const [filters, setFilters] = useState<WorkLogFilterValues>(NO_WORK_LOG_FILTERS);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toasts = useRef(0);
  const sheetScroll = useRef<ScreenHandle>(null);

  const editing =
    sheet?.mode === "edit" ? workLogs.find((entry) => entry.id === sheet.id) : undefined;
  const defaults = defaultWorkLogFormValues({ defaultHourlyRate: null });
  const initial =
    sheet?.mode === "add"
      ? { date: today, description: "", clientName: "", ...defaults }
      : editing && !isWorkLogEntryLocked(editing)
        ? {
            description: editing.description,
            notes: editing.notes ?? "",
            hoursText: String(editing.hoursWorked),
            hourlyRateText: String(editing.hourlyRate),
          }
        : null;

  const finish = (result: InvoicingWriteResult, failedMessage: string, sentToast: string) => {
    setSaving(false);
    if (result === "saved" || result === "kept") {
      setSheetError(null);
      setActionError(null);
      setSheet(null);
      toasts.current += 1;
      // What happened to this save: kept on this phone, or sent.
      setToast({
        message: result === "kept" ? OFFLINE_EDITS.kept : sentToast,
        count: toasts.current,
      });
      return;
    }
    setSheetError(writeLine(result, failedMessage));
    sheetScroll.current?.scrollToTop();
  };

  const handleAdd = async (payload: CreateWorkLogPayload) => {
    if (sheet?.mode !== "add" || saving || !savesLater) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    finish(
      await writes.add(payload, sheet.requestKey),
      WORK_LOG_FORM.addFailed,
      WORK_LOG_FORM.addedToast,
    );
  };

  const handleEdit = async (payload: UpdateWorkLogPayload) => {
    if (sheet?.mode !== "edit" || saving || !savesLater) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    finish(
      await writes.update(sheet.id, payload),
      WORK_LOG_FORM.saveFailed,
      WORK_LOG_FORM.savedToast,
    );
  };

  const close = () => {
    setSheetError(null);
    setSheet(null);
  };

  return (
    <>
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          onInPage={onScrollTop}
          testID="invoicing-toast"
        />
      ) : null}
      {actionError ? <InlineAlert message={actionError} testID="invoicing-action-error" /> : null}
      <View style={styles.section} testID="invoicing-work-log-section">
        <WorkLogList
          entries={workLogs}
          filters={filters}
          onFiltersChange={(next) => setFilters((now) => ({ ...now, ...next }))}
          actions={
            savesLater ? (
              <Button
                label={WORK_LOG_FORM.title}
                icon="plus"
                testID="invoicing-add-work-log"
                onPress={() => {
                  setActionError(null);
                  setSheet({ mode: "add", requestKey: Crypto.randomUUID() });
                }}
              />
            ) : null
          }
          offline={!savesLater}
          notSent={notSent}
          onEdit={(entry) => {
            setActionError(null);
            setSheet({ mode: "edit", id: entry.id });
          }}
        />
      </View>
      <SheetModal
        visible={(sheet?.mode === "add" || sheet?.mode === "edit") && initial !== null}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : close}
      >
        {(sheet?.mode === "add" || sheet?.mode === "edit") && initial ? (
          <Screen testID="work-log-sheet" keyboardAware sheet ref={sheetScroll}>
            <WorkLogEntryForm
              key={sheet.mode === "add" ? `add-${sheet.requestKey}` : `edit-${sheet.id}`}
              mode={sheet.mode}
              initial={initial}
              defaultHourlyRate={null}
              saving={saving}
              error={sheetError}
              offline={!savesLater}
              savesLater={savesLater}
              onSaveAdd={(payload) => void handleAdd(payload)}
              onSaveEdit={(payload) => void handleEdit(payload)}
              onTry={() => setSheetError(null)}
              onInvalid={() => sheetScroll.current?.scrollToTop()}
              onCancel={close}
            />
          </Screen>
        ) : null}
      </SheetModal>
    </>
  );
}

type ReadyData = Extract<InvoicingDataState, { status: "ready" }>;

function Ready({
  data,
  offline,
  sheet,
  onSheetChange: setSheet,
  saving,
  onSavingChange: setSaving,
  actionError,
  onActionErrorChange: setActionError,
  deleteTarget,
  onDeleteTargetChange: setDeleteTarget,
  confirm,
  onConfirmChange: setConfirm,
  onConfirmedOffline,
  settingsDraft,
  onSettingsDraftChange: setSettingsDraft,
  csvShare,
  pdfShare,
  onOpenSelfAssessment,
  onScrollTop,
  now,
}: {
  data: ReadyData;
  offline: boolean;
  sheet: InvoicingSheetState;
  onSheetChange: (next: InvoicingSheetState) => void;
  saving: boolean;
  onSavingChange: (next: boolean) => void;
  actionError: string | null;
  onActionErrorChange: (next: string | null) => void;
  deleteTarget: AppWorkLogEntry | null;
  onDeleteTargetChange: (next: AppWorkLogEntry | null) => void;
  confirm: InvoiceConfirm | null;
  onConfirmChange: (next: InvoiceConfirm | null) => void;
  /** A dialog was confirmed with no connection: the page stays up to show the line. */
  onConfirmedOffline: () => void;
  settingsDraft: InvoicingSettingsFormValues | null;
  onSettingsDraftChange: Dispatch<SetStateAction<InvoicingSettingsFormValues | null>>;
  csvShare: CsvShareDeps | undefined;
  pdfShare: PdfShareDeps | undefined;
  onOpenSelfAssessment: () => void;
  onScrollTop: () => void;
  now: () => Date;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writes = useWorkLogWrites();
  // Offline on a phone that keeps changes, a work log add or change is kept here (11 December
  // 2026); `blocked` is offline with nothing kept, where every write waits for the connection.
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = offline && keepsEdits;
  const blocked = offline && !savesLater;
  const notSent = useWaitingRows();
  const invoiceWrites = useInvoiceWrites();
  const settingsWrites = useInvoicingSettingsWrites();
  const shareCsv = useCsvShare(csvShare);
  const sharePdf = useInvoicePdfShare(pdfShare);
  const reduceMotion = useReduceMotion();

  const { settings, workLogs, invoices, savedPage, today, mtdPosition, invoicesInSelfAssessment } =
    data;
  const [section, setSection] = useState<InvoicingSection>("work-log");
  const [filters, setFilters] = useState<WorkLogFilterValues>(NO_WORK_LOG_FILTERS);
  const [sheetErrorFor, setSheetErrorFor] = useState<{ sheet: string; message: string } | null>(
    null,
  );
  const [toast, setToast] = useState<ToastState | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<CsvKind | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewed = invoices.find((invoice) => invoice.id === previewId);
  const [pdf, setPdf] = useState<"idle" | "busy" | { failed: string }>("idle");
  // One PDF at a time, held in a ref: two taps in one render both read the same `pdf`.
  const pdfInFlight = useRef(false);
  const toasts = useRef(0);
  const sheetScroll = useRef<ScreenHandle>(null);

  const showToast = useCallback((message: string) => {
    toasts.current += 1;
    setToast({ message, count: toasts.current });
  }, []);

  // Key excludes `updatedAt` so a 412 refresh keeps all typed values inside the open sheet.
  const sheetKey = !sheet
    ? ""
    : sheet.mode === "add" || sheet.mode === "draft-invoice"
      ? `${sheet.mode}-${sheet.requestKey}`
      : `${sheet.mode}-${sheet.id}`;
  const sheetError = sheetErrorFor?.sheet === sheetKey ? sheetErrorFor.message : null;
  const setSheetError = (message: string | null) =>
    setSheetErrorFor(message === null ? null : { sheet: sheetKey, message });

  const editingEntry =
    sheet?.mode === "edit" ? workLogs.find((entry) => entry.id === sheet.id) : undefined;
  const editingInvoice =
    sheet?.mode === "edit-invoice"
      ? invoices.find((invoice) => invoice.id === sheet.id)
      : undefined;

  // The work an invoice can take: none with a change not sent yet (a kept add has no id Flump knows;
  // a kept change would be refused once the invoice locks its row).
  const sentWorkLogs = useMemo(
    () => workLogs.filter((entry) => !notSent.has(entry.id)),
    [workLogs, notSent],
  );
  const canBill = sentWorkLogs.some((entry) => entry.invoiceId === null);

  // The rows the list shows, through the engine: the work log CSV holds these, as web.
  const filteredWorkLogs = useMemo(() => filterWorkLog(workLogs, filters), [workLogs, filters]);

  // A line above the sections is scrolled into view when it appears (no state is set here).
  useEffect(() => {
    if (actionError !== null) {
      onScrollTop();
    }
  }, [actionError, onScrollTop]);

  // Outside the UK no UK tax year is named. Nothing goes to Self Assessment there, or while its
  // rollout flag is off.
  const ukRules = useUkRules();
  const selfAssessmentOn =
    isFeatureOn(useFeatures({ enabled: !offline }), "selfAssessment") && ukRules;
  const kpiItems = useMemo(
    () =>
      savedPage.kpiItems
        .filter((item) => ukRules || item.key !== "paid-in-tax-year")
        .map(formatKpiItem),
    [savedPage.kpiItems, ukRules],
  );
  const sectionOptions = useMemo(
    () => [
      { value: "work-log" as const, label: INVOICING_SECTIONS.workLog },
      { value: "invoices" as const, label: invoicesSectionLabel(savedPage.invoiceCount) },
      {
        value: "settings" as const,
        label: INVOICING_SECTIONS.settings,
        shortLabel: INVOICING_SECTIONS.settingsShort,
      },
    ],
    [savedPage.invoiceCount],
  );

  const finishSheetWrite = (
    result: InvoicingWriteResult,
    failedMessage: string,
    successToast: string,
    refusal: string | null = null,
  ) => {
    setSaving(false);
    if (result === "saved" || result === "kept") {
      setSheetError(null);
      setActionError(null);
      setSheet(null);
      // What happened to this save (kept on this phone, or sent), whatever the network.
      showToast(result === "kept" ? OFFLINE_EDITS.kept : successToast);
      return;
    }
    setSheetError(refusal ?? writeLine(result, failedMessage));
    sheetScroll.current?.scrollToTop();
  };

  const handleAdd = async (payload: CreateWorkLogPayload) => {
    if (sheet?.mode !== "add" || saving || blocked) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    // One idempotency key per add sheet opening, kept until a definite answer closes the sheet,
    // even if a field changed after an unknown outcome. If the first POST landed, the server
    // replays it (same body) or answers 422 (changed body), which reads as unknown again while the
    // list reload shows the entry, so a timed-out add is never stored twice. A refused POST
    // releases the key on the server, so reusing it after a refusal is safe too.
    finishSheetWrite(
      await writes.add(payload, sheet.requestKey),
      WORK_LOG_FORM.addFailed,
      WORK_LOG_FORM.addedToast,
    );
  };

  const handleEdit = async (payload: UpdateWorkLogPayload) => {
    if (sheet?.mode !== "edit" || saving || blocked) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    finishSheetWrite(
      await writes.update(sheet.id, payload),
      WORK_LOG_FORM.saveFailed,
      WORK_LOG_FORM.savedToast,
    );
  };

  /** A dialog confirmed with no connection sends nothing and says so. */
  const holdOffline = () => {
    onConfirmedOffline();
    setActionError(SAVED_FIGURES.changes);
    onScrollTop();
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (target && offline) {
      holdOffline();
      return;
    }
    if (!target || saving) {
      return;
    }
    setSaving(true);
    setActionError(null);
    const result = await writes.remove(target.id);
    setSaving(false);
    if (result === "saved") {
      showToast(WORK_LOG_FORM.deletedToast);
      return;
    }
    setActionError(writeLine(result, WORK_LOG_FORM.deleteFailed));
    onScrollTop();
  };

  const handleCreateInvoice = async (payload: CreateInvoicePayload) => {
    if (sheet?.mode !== "draft-invoice" || saving || offline) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    // One idempotency key per draft sheet opening, as the work entry add: a create whose outcome
    // is unknown is retried with the same key, so a timed-out create is never stored twice.
    const { result, refusal } = await invoiceWrites.create(payload, sheet.requestKey);
    if (result === "saved") {
      setSection("invoices");
    }
    finishSheetWrite(
      result,
      DRAFT_INVOICE_FORM.createFailed,
      DRAFT_INVOICE_FORM.createdToast,
      refusal,
    );
  };

  const handleEditInvoice = async (payload: UpdateInvoicePayload) => {
    if (sheet?.mode !== "edit-invoice" || saving || offline) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    const { result, refusal } = await invoiceWrites.update(sheet.id, payload);
    finishSheetWrite(result, INVOICE_ACTIONS.saveFailed, INVOICE_ACTIONS.savedToast, refusal);
  };

  const runInvoiceAction = async (
    action: InvoiceAction,
    invoice: AppInvoice,
    paid?: { date: string; addToSelfAssessment: boolean },
  ) => {
    if (saving || offline) {
      return;
    }
    setSaving(true);
    setActionError(null);
    // If-Match is the version the person acted on (the card tapped, or the one the dialog was
    // opened with), so a change read in meanwhile is a conflict rather than a silent overwrite.
    const version = invoice.updatedAt;
    // A refusal the person can act on shows its own reason, as web.
    let refusal: string | null = null;
    let result: InvoicingWriteResult;
    switch (action) {
      case "issue":
        result = await invoiceWrites.issue(invoice.id, version);
        break;
      case "mark-paid":
        result = await invoiceWrites.markPaid(
          invoice.id,
          paid?.date ?? today,
          version,
          paid?.addToSelfAssessment ?? false,
        );
        break;
      case "void":
        result = await invoiceWrites.voidInvoice(invoice.id, version);
        break;
      case "change-paid-date":
        ({ result, refusal } = await invoiceWrites.changePaidDate(
          invoice.id,
          paid?.date ?? today,
          version,
        ));
        break;
      case "mark-unpaid":
        ({ result, refusal } = await invoiceWrites.markUnpaid(invoice.id, version));
        break;
      case "restore-draft":
        ({ result, refusal } = await invoiceWrites.restoreToDraft(invoice.id, version));
        break;
      case "delete-draft":
        result = await invoiceWrites.remove(invoice.id, version);
        break;
      case "sync-to-tax":
        result = await invoiceWrites.syncToTax(invoice.id, version);
        break;
    }
    setSaving(false);
    const lines = INVOICE_ACTION_LINES[action];
    if (result === "saved") {
      showToast(lines.toast);
      return;
    }
    setActionError(refusal ?? writeLine(result, lines.failed));
    onScrollTop();
  };

  /** The "Mark as paid" sheet sends its date and Self Assessment choice; void and delete none. */
  const handleConfirmInvoice = (paidDate?: string, addToSelfAssessment?: boolean) => {
    const target = confirm;
    setConfirm(null);
    if (!target) {
      return;
    }
    if (offline) {
      holdOffline();
      return;
    }
    void runInvoiceAction(
      target.kind,
      target.invoice,
      paidDate === undefined
        ? undefined
        : { date: paidDate, addToSelfAssessment: addToSelfAssessment ?? false },
    );
  };

  const handleSaveSettings = async (payload: UpdateInvoicingSettingsPayload) => {
    if (saving || offline) {
      return;
    }
    setSaving(true);
    setSettingsError(null);
    // The fields are read-only while the save is in flight; the draft is cleared only if it is
    // still what was sent, so nothing typed meanwhile is lost.
    const sent = settingsDraft;
    const result = await settingsWrites.save(payload);
    setSaving(false);
    if (result === "saved") {
      // The form shows the settings as saved (and read again) from now on.
      setSettingsDraft((current) => (current === sent ? null : current));
      showToast(INVOICING_SETTINGS_FORM.savedToast);
      return;
    }
    // A conflict keeps what was typed: the draft stays while the settings are read again.
    setSettingsError(writeLine(result, INVOICING_SETTINGS_FORM.saveFailed));
  };

  /** Writes the engine's CSV to the cache, opens the share sheet, and deletes it when it closes. */
  const handleExport = async (kind: CsvKind) => {
    if (exporting !== null) {
      return;
    }
    setActionError(null);
    setExporting(kind);
    const artifact =
      kind === "work-log"
        ? buildWorkLogsCsvExport(filteredWorkLogs, savedPage.invoiceNumberById, today)
        : buildInvoicesCsvExport(invoices, today);
    const outcome = await shareCsv(artifact);
    setExporting(null);
    if (outcome === "failed") {
      setActionError(INVOICING_EXPORT.failed);
    }
  };

  const handleSharePdf = async (invoice: AppInvoice, options: InvoicePrintOptions) => {
    if (pdfInFlight.current) {
      return;
    }
    pdfInFlight.current = true;
    setPdf("busy");
    let outcome: Awaited<ReturnType<typeof sharePdf>> = "failed";
    try {
      outcome = await sharePdf(buildInvoicePdfArtifact(invoice, settings, options));
    } finally {
      pdfInFlight.current = false;
      setPdf(outcome === "failed" ? { failed: invoice.id } : "idle");
    }
  };

  const closePreview = () => {
    setPreviewId(null);
    setPdf((now) => (now === "busy" ? now : "idle"));
  };

  const paidDateFor =
    confirm?.kind === "mark-paid" || confirm?.kind === "change-paid-date" ? confirm : null;
  const taxRecordOf = (invoice: AppInvoice) =>
    invoicesInSelfAssessment?.invoiceRecords.find((record) => record.id === invoice.taxRecordId);
  const markUnpaidMessage = (invoice: AppInvoice) => {
    if (!invoice.taxRecordId) {
      return MARK_UNPAID.message;
    }
    const record = taxRecordOf(invoice);
    const removed = record
      ? markUnpaidRecordRemoved(
          formatPounds(record.amount, invoicingMoneyFractionDigits(record.amount)),
          formatDate(record.date, { placeholder: record.date }),
        )
      : MARK_UNPAID.recordRemoved;
    return `${MARK_UNPAID.message} ${removed}`;
  };

  const workLogSheetInitial =
    sheet?.mode === "add"
      ? {
          date: today,
          description: "",
          clientName: "",
          hoursText: savedPage.workLogDefaults.hoursText,
          hourlyRateText: savedPage.workLogDefaults.hourlyRateText,
        }
      : editingEntry
        ? {
            description: editingEntry.description,
            notes: editingEntry.notes ?? "",
            hoursText: String(editingEntry.hoursWorked),
            hourlyRateText: String(editingEntry.hourlyRate),
          }
        : null;

  return (
    <>
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          onInPage={onScrollTop}
          testID="invoicing-toast"
        />
      ) : null}
      {/* Two by two on a phone; from 840 in one row, as web's strip of four (KpiStrip's wide rule).
          Someone new sees no strip of zeros. */}
      {workLogs.length === 0 && invoices.length === 0 ? null : (
        <KpiStrip items={kpiItems} testID="invoicing-strip" />
      )}
      {actionError ? <InlineAlert message={actionError} testID="invoicing-action-error" /> : null}
      <OptionList
        label={INVOICING_PAGE.sectionsLabel}
        labelHidden
        variant="segmented"
        options={sectionOptions}
        value={section}
        onChange={setSection}
        testID="invoicing-sections"
      />

      {section === "work-log" ? (
        <View style={styles.section} testID="invoicing-work-log-section">
          <WorkTimerSection
            workLogs={workLogs}
            defaultHourlyRate={settings.defaultHourlyRate}
            offline={offline}
            now={now}
          />
          <WorkLogList
            entries={workLogs}
            filters={filters}
            onFiltersChange={(next) => setFilters((now) => ({ ...now, ...next }))}
            actions={
              <>
                {blocked ? null : (
                  <Button
                    label={WORK_LOG_FORM.title}
                    testID="invoicing-add-work-log"
                    onPress={() => {
                      setActionError(null);
                      setSheet({ mode: "add", requestKey: Crypto.randomUUID() });
                    }}
                  />
                )}
                {offline ? null : (
                  <Button
                    label={DRAFT_INVOICE_FORM.open}
                    variant="secondary"
                    disabled={!canBill}
                    testID="invoicing-open-draft"
                    onPress={() => {
                      setActionError(null);
                      setSheet({ mode: "draft-invoice", requestKey: Crypto.randomUUID() });
                    }}
                  />
                )}
                <Button
                  label={INVOICING_EXPORT.workLogCsv}
                  variant="secondary"
                  pending={exporting === "work-log"}
                  disabled={filteredWorkLogs.length === 0 || exporting === "invoices"}
                  testID="invoicing-export-work-log"
                  onPress={() => void handleExport("work-log")}
                />
              </>
            }
            offline={blocked}
            notSent={notSent}
            onEdit={(entry) => {
              setActionError(null);
              setSheet({ mode: "edit", id: entry.id });
            }}
            // A delete still needs the connection.
            onDelete={
              offline
                ? undefined
                : (entry) => {
                    setActionError(null);
                    setDeleteTarget(entry);
                  }
            }
          />
        </View>
      ) : section === "invoices" ? (
        <View style={styles.section} testID="invoicing-invoices-section">
          <SectionHeader
            title={INVOICING_SECTIONS.invoicesTitle}
            description={INVOICING_SECTIONS.invoicesSubtitle}
          />
          <Button
            label={INVOICING_EXPORT.invoicesCsv}
            variant="secondary"
            pending={exporting === "invoices"}
            disabled={invoices.length === 0 || exporting === "work-log"}
            testID="invoicing-export-invoices"
            onPress={() => void handleExport("invoices")}
          />
          <HistoryBars
            bars={selectPaidInvoiceBars(invoices, today)}
            of="invoices"
            testID="invoicing-paid-each-month"
          />
          {savedPage.invoiceCount === 0 ? (
            <Card variant="glass" testID="invoicing-invoices-empty">
              <Text color="secondary">{INVOICE_ACTIONS.empty}</Text>
            </Card>
          ) : (
            savedPage.invoices.map((card) => (
              <InvoiceCard
                key={card.invoice.id}
                card={card}
                vatNumber={settings.vatNumber}
                ukRules={ukRules}
                selfAssessmentOn={selfAssessmentOn}
                otherIncomeTaxYears={
                  invoicesInSelfAssessment && invoicesInSelfAssessment.otherIncomeTaxYears
                }
                offline={offline}
                busy={saving}
                onEditDraft={(invoice) => {
                  setActionError(null);
                  setSheet({ mode: "edit-invoice", id: invoice.id });
                }}
                onIssue={(invoice) => void runInvoiceAction("issue", invoice)}
                onMarkPaid={(invoice) => {
                  setActionError(null);
                  // Today in London, read at the tap: the sheet's default and latest paid date.
                  setConfirm({ kind: "mark-paid", invoice, today: getUkCalendarDate(now()) });
                }}
                onChangePaidDate={(invoice) => {
                  setActionError(null);
                  setConfirm({
                    kind: "change-paid-date",
                    invoice,
                    today: getUkCalendarDate(now()),
                  });
                }}
                onMarkUnpaid={(invoice) => {
                  setActionError(null);
                  setConfirm({ kind: "mark-unpaid", invoice });
                }}
                onRestoreDraft={(invoice) => void runInvoiceAction("restore-draft", invoice)}
                onVoid={(invoice) => {
                  setActionError(null);
                  setConfirm({ kind: "void", invoice });
                }}
                onDeleteDraft={(invoice) => {
                  setActionError(null);
                  setConfirm({ kind: "delete-draft", invoice });
                }}
                onSyncToTax={(invoice) => void runInvoiceAction("sync-to-tax", invoice)}
                onViewSelfAssessment={onOpenSelfAssessment}
                onPreview={(invoice) => setPreviewId(invoice.id)}
              />
            ))
          )}
        </View>
      ) : (
        <View style={styles.section} testID="invoicing-settings-section">
          <SectionHeader
            title={INVOICING_SECTIONS.settings}
            description={INVOICING_SECTIONS.settingsSubtitle}
          />
          <Card variant="glass">
            <InvoicingSettingsForm
              values={settingsDraft ?? settingsFormValues(settings)}
              onChange={setSettingsDraft}
              nextInvoiceNumber={savedPage.nextInvoiceNumber}
              saving={saving}
              error={settingsError}
              offline={offline}
              onSave={(payload) => void handleSaveSettings(payload)}
              onTry={() => setSettingsError(null)}
            />
          </Card>
        </View>
      )}

      {ukRules ? (
        <MtdNotice
          copy={mtdNoticeCopy(mtdPosition)}
          onOpenLink={(href) => void Linking.openURL(href)}
        />
      ) : null}

      <SheetModal
        visible={
          sheet?.mode === "draft-invoice" ||
          (sheet?.mode === "edit-invoice" && editingInvoice !== undefined) ||
          ((sheet?.mode === "add" || sheet?.mode === "edit") && workLogSheetInitial !== null)
        }
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : () => setSheet(null)}
      >
        {sheet?.mode === "draft-invoice" ? (
          <Screen testID="draft-invoice-sheet" keyboardAware sheet ref={sheetScroll}>
            <DraftInvoiceForm
              key={sheetKey}
              nextInvoiceNumber={savedPage.nextInvoiceNumber}
              takenInvoiceNumbers={invoices.map((invoice) => invoice.invoiceNumber)}
              entries={sentWorkLogs}
              startFrom={filters}
              vatNumber={settings.vatNumber}
              paymentTermsDays={settings.defaultPaymentTermsDays}
              initialIssueDate={today}
              saving={saving}
              error={sheetError}
              offline={offline}
              onSave={(payload) => void handleCreateInvoice(payload)}
              onTry={() => setSheetError(null)}
              onInvalid={() => sheetScroll.current?.scrollToTop()}
              onCancel={() => setSheet(null)}
            />
          </Screen>
        ) : sheet?.mode === "edit-invoice" && editingInvoice ? (
          <Screen testID="invoice-edit-sheet" keyboardAware sheet ref={sheetScroll}>
            <InvoiceEditForm
              key={sheetKey}
              invoiceNumber={editingInvoice.invoiceNumber}
              takenInvoiceNumbers={invoices
                .filter((invoice) => invoice.id !== editingInvoice.id)
                .map((invoice) => invoice.invoiceNumber)}
              initial={editingInvoice}
              saving={saving}
              error={sheetError}
              offline={offline}
              onSave={(payload) => void handleEditInvoice(payload)}
              onTry={() => setSheetError(null)}
              onInvalid={() => sheetScroll.current?.scrollToTop()}
              onCancel={() => setSheet(null)}
            />
          </Screen>
        ) : (sheet?.mode === "add" || sheet?.mode === "edit") && workLogSheetInitial ? (
          <Screen testID="work-log-sheet" keyboardAware sheet ref={sheetScroll}>
            <WorkLogEntryForm
              key={sheetKey}
              mode={sheet.mode}
              initial={workLogSheetInitial}
              defaultHourlyRate={settings.defaultHourlyRate}
              saving={saving}
              error={sheetError}
              offline={blocked}
              savesLater={savesLater}
              onSaveAdd={(payload) => void handleAdd(payload)}
              onSaveEdit={(payload) => void handleEdit(payload)}
              onTry={() => setSheetError(null)}
              onInvalid={() => sheetScroll.current?.scrollToTop()}
              onCancel={() => setSheet(null)}
            />
          </Screen>
        ) : null}
      </SheetModal>

      {deleteTarget ? (
        <ConfirmDialog
          visible
          title={deleteWorkLogTitle(deleteTarget.description)}
          message={WORK_LOG_FORM.deleteConfirmMessage}
          confirmLabel={WORK_LOG_FORM.deleteConfirmLabel}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}

      {confirm?.kind === "mark-unpaid" ? (
        <ConfirmDialog
          visible
          title={markUnpaidTitle(confirm.invoice.invoiceNumber)}
          message={markUnpaidMessage(confirm.invoice)}
          confirmLabel={MARK_UNPAID.confirm}
          tone="default"
          onConfirm={() => handleConfirmInvoice()}
          onCancel={() => setConfirm(null)}
        />
      ) : null}

      {confirm?.kind === "void" || confirm?.kind === "delete-draft" ? (
        <ConfirmDialog
          visible
          title={
            confirm.kind === "void"
              ? voidInvoiceTitle(confirm.invoice.invoiceNumber)
              : deleteDraftTitle(confirm.invoice.invoiceNumber)
          }
          message={
            confirm.kind === "void"
              ? INVOICE_ACTIONS.voidConfirmMessage
              : INVOICE_ACTIONS.deleteConfirmMessage
          }
          confirmLabel={
            confirm.kind === "void"
              ? INVOICE_ACTIONS.voidConfirmLabel
              : INVOICE_ACTIONS.deleteConfirmLabel
          }
          tone="destructive"
          onConfirm={() => handleConfirmInvoice()}
          onCancel={() => setConfirm(null)}
        />
      ) : null}

      <SheetWindow
        visible={previewed !== undefined}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={closePreview}
        onLinkClose={closePreview}
      >
        {previewed ? (
          <Screen testID="invoice-preview-sheet" sheet>
            <InvoicePreview
              key={previewed.id}
              invoice={previewed}
              settings={settings}
              pdf={typeof pdf === "string" ? pdf : pdf.failed === previewed.id ? "failed" : "idle"}
              onShare={(options) => void handleSharePdf(previewed, options)}
              onClose={closePreview}
            />
          </Screen>
        ) : null}
      </SheetWindow>

      <SheetModal
        visible={paidDateFor !== null}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setConfirm(null)}
      >
        {paidDateFor ? (
          <Screen testID="mark-paid-sheet" keyboardAware sheet>
            <MarkPaidForm
              key={paidDateFor.invoice.id}
              invoiceNumber={paidDateFor.invoice.invoiceNumber}
              issueDate={paidDateFor.invoice.issueDate}
              payment={
                paidDateFor.invoice.paidDate
                  ? {
                      paidDate: paidDateFor.invoice.paidDate,
                      recordDate: paidDateFor.invoice.taxRecordId
                        ? (taxRecordOf(paidDateFor.invoice)?.date ?? paidDateFor.invoice.paidDate)
                        : null,
                    }
                  : null
              }
              otherIncomeTaxYears={
                invoicesInSelfAssessment && invoicesInSelfAssessment.otherIncomeTaxYears
              }
              todayIso={paidDateFor.today}
              ukRules={ukRules}
              selfAssessmentOn={selfAssessmentOn}
              onConfirm={handleConfirmInvoice}
              onCancel={() => setConfirm(null)}
            />
          </Screen>
        ) : null}
      </SheetModal>
    </>
  );
}

/**
 * The work timer above the work log (web's WorkTimerCard). Read from Flump each time the page
 * loads; while the timer has not been read (offline at first, or it failed to load) the card is
 * left out rather than shown as stopped.
 */
function WorkTimerSection({
  workLogs,
  defaultHourlyRate,
  offline,
  now,
}: {
  workLogs: ReadonlyArray<AppWorkLogEntry>;
  defaultHourlyRate: number | null;
  offline: boolean;
  now: () => Date;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const timer = useWorkTimer(!offline);
  const { start, stop, discard } = useWorkTimerChanges();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toasts = useRef(0);
  // The timer can add time to any entry not on an invoice, newest first.
  const entries = useMemo(
    () =>
      // `filter` makes the copy that `sort` changes. Not `toSorted`: Hermes does not have it.
      workLogs
        .filter((entry) => entry.invoiceId === null)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
        ),
    [workLogs],
  );
  if (timer.data === undefined) {
    return null;
  }
  const say = (message: string) => {
    toasts.current += 1;
    setToast({ message, count: toasts.current });
  };
  const fail = (kind: "start" | "stop" | "discard", cause: unknown, line: string) =>
    setError(workTimerRefusal(kind, cause) ?? line);

  return (
    <Card variant="glass" style={styles.addCard}>
      {toast ? <Toast key={toast.count} message={toast.message} testID="work-timer-toast" /> : null}
      <WorkTimerCard
        timer={timer.data.timer}
        entries={entries}
        defaultHourlyRate={defaultHourlyRate}
        busy={start.isPending || stop.isPending || discard.isPending}
        offline={offline}
        error={error}
        now={now}
        onStart={(payload) => {
          setError(null);
          start.mutate(payload, {
            onError: (cause) => fail("start", cause, WORK_TIMER_COPY.startFailed),
          });
        }}
        onStop={(timerId) => {
          setError(null);
          stop.mutate(timerId, {
            onSuccess: say,
            onError: (cause) => fail("stop", cause, WORK_TIMER_COPY.stopFailed),
          });
        }}
        onDiscard={(timerId) => {
          setError(null);
          discard.mutate(timerId, {
            onError: (cause) => fail("discard", cause, WORK_TIMER_COPY.discardFailed),
          });
        }}
      />
    </Card>
  );
}

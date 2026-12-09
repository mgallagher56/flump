import { isWorkLogEntryLocked } from "@flump/finance-engine/invoicing";
import type {
  CreateWorkLogPayload,
  InvoicingKpiItem,
  UpdateWorkLogPayload,
  WorkLogBilledFilter,
} from "@flump/finance-engine/invoicing";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { formatPounds } from "../../components/Money/Money";
import { MtdNotice } from "../../components/MtdNotice/MtdNotice";
import { OptionList } from "../../components/OptionList/OptionList";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { WorkLogEntryForm } from "../../components/WorkLogEntryForm/WorkLogEntryForm";
import { WorkLogList } from "../../components/WorkLogList/WorkLogList";
import { CHECK_IN } from "../../copy/checkIn";
import {
  deleteWorkLogTitle,
  hoursText,
  INVOICING_PAGE,
  INVOICING_SECTIONS,
  INVOICING_STRIP,
  invoicesSectionLabel,
  issuedCountCaption,
  paidInTaxYearCaption,
  paidInTaxYearLabel,
  unbilledEntriesCaption,
  WORK_LOG_FORM,
} from "../../copy/invoicing";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { mtdNoticeCopy } from "../../copy/selfAssessment";
import { useWorkLogWrites } from "../../data/invoicing";
import type { AppWorkLogEntry, InvoicingWriteResult } from "../../data/invoicing";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useInvoicingData } from "../../features/invoicing/useInvoicingData";
import type { InvoicingDataState } from "../../features/invoicing/useInvoicingData";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Invoicing.styles";

const EDGES = ["right", "bottom", "left"] as const;

type InvoicingSection = "work-log" | "invoices" | "settings";

export type WorkLogSheetState =
  | { mode: "add"; requestKey: string }
  | { mode: "edit"; id: string }
  | null;

interface ToastState {
  message: string;
  count: number;
}

export interface InvoicingProps {
  onSignOut: () => void;
  marketingOrigin: string;
  websiteLink: WebLink;
  /** Injected clock for tests. */
  now?: () => Date;
}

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
        caption: INVOICING_STRIP.unbilledAmountCaption,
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
 * Work log and invoicing screen (E12 S23 PR B2):
 * - No HeroFigure (ruling 2)
 * - Four-card KPI strip from `buildInvoicingKpiItems`
 * - Soft-failing Making Tax Digital notice
 * - Three-section OptionList (Work log, Invoices (n), Invoicing settings)
 * - Work log add/edit in a native sheet, delete through ConfirmDialog, filter and search
 */
export function Invoicing({
  onSignOut,
  marketingOrigin,
  websiteLink,
  now = () => new Date(),
}: InvoicingProps) {
  const shell = useContext(ShellContext);
  const offline = shell?.offline ?? false;
  // Held above the offline gate so an open sheet keeps what was typed if the connection drops.
  const [sheet, setSheet] = useState<WorkLogSheetState>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const data = useInvoicingData({ online: !offline, now });
  // A fresh read that removes or bills the entry open in the edit sheet closes it with a line,
  // adjusted during render (React's pattern for state that follows new data), never mid-save.
  if (sheet?.mode === "edit" && data.status === "ready" && !saving) {
    const editing = data.workLogs.find((entry) => entry.id === sheet.id);
    if (editing === undefined || isWorkLogEntryLocked(editing)) {
      setSheet(null);
      setActionError(
        editing === undefined ? WORK_LOG_FORM.deletedElsewhere : WORK_LOG_FORM.lockedElsewhere,
      );
    }
  }
  const skeleton = useDelayedLoading(data.status === "loading");
  const screenRef = useRef<ScreenHandle>(null);
  const scrollTop = useCallback(() => screenRef.current?.scrollToTop(), []);

  if (offline && sheet === null) {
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
      testID="invoicing"
      ref={screenRef}
      onRefresh={data.status === "ready" ? data.refreshAll : undefined}
    >
      <Text color="secondary">{INVOICING_PAGE.description}</Text>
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
          websiteLink={websiteLink}
          onScrollTop={scrollTop}
        />
      )}
    </Screen>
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
  websiteLink,
  onScrollTop,
}: {
  data: ReadyData;
  offline: boolean;
  sheet: WorkLogSheetState;
  onSheetChange: (next: WorkLogSheetState) => void;
  saving: boolean;
  onSavingChange: (next: boolean) => void;
  actionError: string | null;
  onActionErrorChange: (next: string | null) => void;
  websiteLink: WebLink;
  onScrollTop: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writes = useWorkLogWrites();
  const reduceMotion = useReduceMotion();

  const { settings, workLogs, savedPage, today, mtdPosition } = data;
  const [section, setSection] = useState<InvoicingSection>("work-log");
  const [billedFilter, setBilledFilter] = useState<WorkLogBilledFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [sheetErrorFor, setSheetErrorFor] = useState<{ sheet: string; message: string } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<AppWorkLogEntry | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toasts = useRef(0);
  const sheetScroll = useRef<ScreenHandle>(null);

  const showToast = useCallback(
    (message: string) => {
      toasts.current += 1;
      setToast({ message, count: toasts.current });
      onScrollTop();
    },
    [onScrollTop],
  );

  // Key excludes `updatedAt` so a 412 refresh keeps all typed values inside the open sheet.
  const sheetKey = !sheet
    ? ""
    : sheet.mode === "add"
      ? `add-${sheet.requestKey}`
      : `edit-${sheet.id}`;
  const sheetError = sheetErrorFor?.sheet === sheetKey ? sheetErrorFor.message : null;
  const setSheetError = (message: string | null) =>
    setSheetErrorFor(message === null ? null : { sheet: sheetKey, message });

  const editingEntry =
    sheet?.mode === "edit" ? workLogs.find((entry) => entry.id === sheet.id) : undefined;

  // A line above the sections is scrolled into view when it appears (no state is set here).
  useEffect(() => {
    if (actionError !== null) {
      onScrollTop();
    }
  }, [actionError, onScrollTop]);

  const kpiItems = useMemo(() => savedPage.kpiItems.map(formatKpiItem), [savedPage.kpiItems]);
  const sectionOptions = useMemo(
    () => [
      { value: "work-log" as const, label: INVOICING_SECTIONS.workLog },
      { value: "invoices" as const, label: invoicesSectionLabel(savedPage.invoiceCount) },
      { value: "settings" as const, label: INVOICING_SECTIONS.settings },
    ],
    [savedPage.invoiceCount],
  );

  const finishSheetWrite = (
    result: InvoicingWriteResult,
    failedMessage: string,
    successToast: string,
  ) => {
    setSaving(false);
    if (result === "saved") {
      setSheetError(null);
      setActionError(null);
      setSheet(null);
      showToast(successToast);
      return;
    }
    setSheetError(writeLine(result, failedMessage));
    sheetScroll.current?.scrollToTop();
  };

  const handleAdd = async (payload: CreateWorkLogPayload) => {
    if (sheet?.mode !== "add" || saving || offline) {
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
    if (sheet?.mode !== "edit" || saving || offline) {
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

  const handleConfirmDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target || saving || offline) {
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

  const sheetInitial =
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
            hoursText: String(editingEntry.hoursWorked),
            hourlyRateText: String(editingEntry.hourlyRate),
          }
        : null;

  return (
    <>
      {toast ? <Toast key={toast.count} message={toast.message} testID="invoicing-toast" /> : null}
      <KpiStrip items={kpiItems} stackAll testID="invoicing-strip" />
      <MtdNotice
        copy={mtdNoticeCopy(mtdPosition)}
        onOpenLink={(href) => void Linking.openURL(href)}
      />
      {actionError ? <InlineAlert message={actionError} testID="invoicing-action-error" /> : null}
      <OptionList
        label={INVOICING_PAGE.sectionsLabel}
        labelHidden
        options={sectionOptions}
        value={section}
        onChange={setSection}
        testID="invoicing-sections"
      />

      {section === "work-log" ? (
        <View style={styles.section} testID="invoicing-work-log-section">
          {offline ? null : (
            <Card variant="glass" style={styles.addCard}>
              <SectionHeader title={WORK_LOG_FORM.title} description={WORK_LOG_FORM.subtitle} />
              <Button
                label={WORK_LOG_FORM.title}
                testID="invoicing-add-work-log"
                onPress={() => {
                  setActionError(null);
                  setSheet({ mode: "add", requestKey: Crypto.randomUUID() });
                }}
              />
            </Card>
          )}
          <WorkLogList
            entries={workLogs}
            billedFilter={billedFilter}
            onBilledFilterChange={setBilledFilter}
            searchText={searchText}
            onSearchTextChange={setSearchText}
            offline={offline}
            onEdit={(entry) => {
              setActionError(null);
              setSheet({ mode: "edit", id: entry.id });
            }}
            onDelete={(entry) => {
              setActionError(null);
              setDeleteTarget(entry);
            }}
          />
        </View>
      ) : section === "invoices" ? (
        <View style={styles.section} testID="invoicing-invoices-section">
          <SectionHeader
            title={INVOICING_SECTIONS.invoicesTitle}
            description={INVOICING_SECTIONS.invoicesSubtitle}
          />
          <Button
            label={
              websiteLink.exact ? INVOICING_SECTIONS.openInvoicesOnWebsite : OPEN_FLUMP_WEBSITE
            }
            accessibilityLabel={websiteButtonName(
              websiteLink,
              INVOICING_SECTIONS.openInvoicesOnWebsite,
            )}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="invoicing-invoices-website"
            onPress={() => void Linking.openURL(websiteLink.url)}
          />
        </View>
      ) : (
        <View style={styles.section} testID="invoicing-settings-section">
          <SectionHeader
            title={INVOICING_SECTIONS.settings}
            description={INVOICING_SECTIONS.settingsSubtitle}
          />
          <Button
            label={
              websiteLink.exact ? INVOICING_SECTIONS.openSettingsOnWebsite : OPEN_FLUMP_WEBSITE
            }
            accessibilityLabel={websiteButtonName(
              websiteLink,
              INVOICING_SECTIONS.openSettingsOnWebsite,
            )}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="invoicing-settings-website"
            onPress={() => void Linking.openURL(websiteLink.url)}
          />
        </View>
      )}

      <SheetModal
        visible={sheet !== null && sheetInitial !== null}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : () => setSheet(null)}
      >
        {sheet && sheetInitial ? (
          <Screen testID="work-log-sheet" keyboardAware sheet ref={sheetScroll}>
            <WorkLogEntryForm
              key={sheetKey}
              mode={sheet.mode}
              initial={sheetInitial}
              defaultHourlyRate={settings.defaultHourlyRate}
              saving={saving}
              error={sheetError}
              offline={offline}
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
    </>
  );
}

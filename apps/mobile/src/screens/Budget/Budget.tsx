import {
  BREATHING_ROOM,
  BUDGET,
  budgetDatesText,
  CATEGORIES,
  deleteMessage,
  deleteTitle,
  EDITOR,
  EMPTY,
  housingTenureLabel,
  linkedSourceText,
  OVERVIEW,
  optionHint,
  RUNWAY,
  runwayAnnouncement,
  runwayResultSpoken,
  runwaySummaryModified,
  runwaySummarySaved,
  SAFE_TO_SPEND_LABEL,
  safeToSpendLine,
} from "@flump/copy/budget";
import { childcareBudgetNote } from "@flump/copy/childcare";
import { HOUSEHOLD_SWITCH } from "@flump/copy/household";
import {
  budgetAmountInMonth,
  breathingRoomPhrase,
  childcareBudgetPlan,
  clampRunwayCut,
  clampRunwayLump,
  describeBreathingRoom,
  isFigureKnown,
  listedEntryDates,
  runwayIllustration,
  savedBreathingRoomTarget,
  sortedAmountChanges,
} from "@flump/finance-engine/budget";
import type {
  BudgetDatesValues,
  BudgetMonth,
  RunwayScenarioInputs,
} from "@flump/finance-engine/budget";
import { budgetGoingOutTotal, missingWizardCommonItems } from "@flump/finance-engine/budget";
import type { LearnSlug } from "@repo/ui/learn";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Linking, View } from "react-native";
import { BreathingRoom } from "../../components/BreathingRoom/BreathingRoom";
import { BreathingRoomTarget } from "../../components/BreathingRoomTarget/BreathingRoomTarget";
import { BudgetCategoryList } from "../../components/BudgetCategoryList/BudgetCategoryList";
import { BudgetEditor } from "../../components/BudgetEditor/BudgetEditor";
import type {
  BudgetEditorProps,
  EditorSectionView,
} from "../../components/BudgetEditor/BudgetEditor";
import { BudgetEntryForm } from "../../components/BudgetEntryForm/BudgetEntryForm";
import type {
  EntryValues,
  ValidEntryValues,
} from "../../components/BudgetEntryForm/BudgetEntryForm";
import { BudgetSetupWizard } from "../../components/BudgetSetupWizard/BudgetSetupWizard";
import type { BudgetSetupWizardProps } from "../../components/BudgetSetupWizard/BudgetSetupWizard";
import { Button } from "../../components/Button/Button";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { DatedBudgetLines } from "../../components/DatedBudgetLines/DatedBudgetLines";
import { DebtHelpLink } from "../../components/DebtHelpLink/DebtHelpLink";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HouseholdBudget } from "../../components/HouseholdBudget/HouseholdBudget";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { LivingCostsHelp } from "../../components/LivingCostsHelp/LivingCostsHelp";
import { OptionList } from "../../components/OptionList/OptionList";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Switch } from "../../components/Switch/Switch";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { unreadableError, useUnreadable } from "../../components/ToolInputs/ToolInputs";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE } from "../../copy/navigation";
import { OFFLINE_EDITS, rowNotes } from "../../copy/offline";
import { useUkRules } from "../../country/ukRules";
import {
  BREATHING_ROOM_TARGET_FIELDS,
  useBudgetEntriesQuery,
  useBudgetWrites,
} from "../../data/budget";
import type { AppBudgetEntry, BudgetWriteResult } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { useFeaturesRead } from "../../data/features";
import {
  useHouseholdBudget,
  useHouseholdBudgetLineSharing,
  useHouseholdMembership,
} from "../../data/household";
import { isLocalRow, PROFILE_ROW } from "../../data/outbox";
import { useNotSentNote, useOutboxContext, useWaitingRows } from "../../data/OutboxProvider";
import { useChecklistMutations, useProfile, useSaveProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import {
  categoryChoices,
  defaultEssential,
  editableRow,
  editorSections,
} from "../../features/budget/budgetModel";
import { useAddOwnEntry } from "../../features/budget/useAddOwnEntry";
import { useBudgetData } from "../../features/budget/useBudgetData";
import type {
  BudgetDataState,
  BudgetPageRow,
  BudgetPageState,
} from "../../features/budget/useBudgetData";
import { clearChildcareHandOver, peekChildcareHandOver } from "../../navigation/childcareHandOver";
import { usePageActions, usePlusHeld } from "../../navigation/pageActions";
import { CHILDCARE_REQUEST_PREFIX } from "../../navigation/quickActions";
import { useScreenFocused } from "../../navigation/screenFocus";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";

/** Where the "Add an expense" quick action opens the add sheet: everyday expenses. */
const ADD_EXPENSE_CATEGORY = "expenses";

/** The Budget tab sits under the tab header and above the tab bar, which pad the top and bottom. */
const TAB_EDGES = ["right", "left"] as const;

/** The rows whose waiting change marks the Breathing room target "Not sent yet". */
const TARGET_ROWS = [{ row: PROFILE_ROW, fields: BREATHING_ROOM_TARGET_FIELDS }];

/** The website pages the Budget tab links to until the app has them (S12, S15). */
export interface BudgetWebLinks {
  /** Web's Budget page: linked and joint entries, categories and housing. */
  budget: WebLink;
}

export interface BudgetProps {
  /** Sign out, offered by the terms screen. */
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  links: BudgetWebLinks;
  /** Opens the app's Accounts tab, where the savings accounts are listed (S6). */
  onOpenAccounts: () => void;
  /** Opens the app's Mortgage screen, which a mortgage holder's housing row leads to (S11). */
  onOpenMortgage: () => void;
  /** Opens the Pay tab's Edit pay details sheet so a person can add their salary. */
  onAddSalary: () => void;
  /** Opens a money guide in the app, from the "Help with living costs" note. */
  onOpenGuide: (slug: LearnSlug) => void;
  /**
   * Opened from setup's "Finish and add common budget items" (web's `?setup=common`) or Home's
   * budget strip: the wizard opens once, for setup on an empty budget, otherwise to add the
   * common items it lacks (S15).
   */
  openWizard?: boolean;
  /**
   * The wizard opened from `openWizard`, or the request was dropped (offline, or not set up): the
   * route forgets the request, so Back or a later visit never reopens it.
   */
  onWizardOpened?: () => void;
  /**
   * The "Add an expense" quick action (`/budget?add=`): a fresh value opens the add sheet on
   * everyday expenses once, as Work log's `log` does. Dropped offline or when not set up.
   */
  addRequest?: string;
  /** Called once an add request is taken or dropped, so the route can forget it. */
  onAddHandled?: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

const open = (link: WebLink) => () => void Linking.openURL(link.url);

/**
 * The Budget tab (E12 S10, plan 9.10b): web's Budget page for the same rows. The title, the rates
 * sentence, the overview (hero and two figures, each with its working), where the money goes, Breathing room
 * with what it counts, the what-if zone, and the debt help line, in web's order and words. "Edit
 * budget" opens the editor in place, as web's, where the person's own sole, unlinked entries are
 * added, changed and deleted in a sheet; linked and joint entries are changed on the website for
 * now. Every figure comes from the engine (`selectBudgetPageFromRows`, `runwayIllustration`).
 */
export function Budget({
  onSignOut,
  marketingOrigin,
  links,
  onOpenAccounts,
  onOpenMortgage,
  onAddSalary,
  onOpenGuide,
  openWizard = false,
  onWizardOpened,
  addRequest,
  onAddHandled,
  now = () => new Date(),
}: BudgetProps) {
  const data = useBudgetData(now);
  const { refreshAll } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  // Pull to refresh reads again everything the page shows: the check-in's reads and the budget.
  // The household's two reads are read again only while they are in use here.
  const queryClient = useQueryClient();
  const onRefresh = () =>
    Promise.all([
      refreshAll(),
      budget.refetch(),
      queryClient.invalidateQueries({ queryKey: queryKeys.household(), exact: true }),
      queryClient.invalidateQueries({ queryKey: queryKeys.householdBudget() }),
    ]).then(() => undefined);
  const skeleton = useDelayedLoading(data.status === "loading");
  // "Saved" and a save's error sit in the flow at the top of the page (Toast has no floating), so
  // after a change made far down the editor the page scrolls back to them, as the account form
  // does with its alert; otherwise they were out of sight (Maestro's budget flow).
  const screenRef = useRef<ScreenHandle>(null);
  const showMessages = useCallback(() => screenRef.current?.scrollToTop(), []);
  // Not set up: the wizard cannot open here, so the request is dropped, never kept for later.
  const notSetUp = data.status === "notSetUp";
  useEffect(() => {
    if (openWizard && notSetUp) {
      onWizardOpened?.();
    }
  }, [openWizard, notSetUp, onWizardOpened]);
  useEffect(() => {
    if (addRequest !== undefined && notSetUp) {
      onAddHandled?.();
    }
  }, [addRequest, notSetUp, onAddHandled]);
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={TAB_EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={TAB_EDGES} />;
  }
  return (
    <Screen edges={TAB_EDGES} column="wide" testID="budget" onRefresh={onRefresh} ref={screenRef}>
      {/* The title is the header's page title (AppHeader); its line opens the page. */}
      <Text color="secondary">{BUDGET.subtitle}</Text>
      <Body
        data={data}
        skeleton={skeleton}
        links={links}
        onOpenAccounts={onOpenAccounts}
        onOpenMortgage={onOpenMortgage}
        onAddSalary={onAddSalary}
        onOpenGuide={onOpenGuide}
        onMessage={showMessages}
        openWizard={openWizard}
        onWizardOpened={onWizardOpened}
        addRequest={addRequest}
        onAddHandled={onAddHandled}
      />
    </Screen>
  );
}

function Body({
  data,
  skeleton,
  links,
  onOpenAccounts,
  onOpenMortgage,
  onAddSalary,
  onOpenGuide,
  onMessage,
  openWizard,
  onWizardOpened,
  addRequest,
  onAddHandled,
}: {
  data: Exclude<BudgetDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  links: BudgetWebLinks;
  onOpenAccounts: () => void;
  onOpenMortgage: () => void;
  onAddSalary: () => void;
  onOpenGuide: (slug: LearnSlug) => void;
  onMessage: () => void;
  openWizard: boolean;
  onWizardOpened?: () => void;
  addRequest?: string;
  onAddHandled?: () => void;
}) {
  if (data.status === "error") {
    // Never "No budget yet" or £0 for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={BUDGET.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="budget-error"
        retryTestID="budget-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={OVERVIEW.leftOver}
        value={null}
        loading
        loadingLabel={BUDGET.loading}
        testID="budget-hero-loading"
      />
    ) : null;
  }
  return (
    <Ready
      data={data}
      links={links}
      onOpenAccounts={onOpenAccounts}
      onOpenMortgage={onOpenMortgage}
      onAddSalary={onAddSalary}
      onOpenGuide={onOpenGuide}
      onMessage={onMessage}
      openWizard={openWizard}
      onWizardOpened={onWizardOpened}
      addRequest={addRequest}
      onAddHandled={onAddHandled}
    />
  );
}

type ReadyData = Extract<BudgetDataState, { status: "ready" }>;

/** What a sheet opens filled in with, over an empty form or a saved entry's own values. */
interface SheetPrefill {
  values: Partial<EntryValues>;
  /** Where the values come from, in words. */
  note: string;
  /** Names the form, which keeps what is typed when the entry it saves to changes. */
  key: string;
}

/** The sheet over the page: adding to a category, or editing one saved row. */
type Sheet =
  /**
   * `requestKey` is the add's Idempotency-Key, made when the sheet opens (expo-crypto: Hermes has no
   * global `crypto.randomUUID`), so a retry of the same add is one entry and the next add is new.
   */
  | { mode: "add"; category: string; requestKey: string; prefill?: SheetPrefill }
  | { mode: "edit"; id: string; row: AppBudgetEntry; prefill?: SheetPrefill }
  | null;

/** The childcare calculator's cost a month: `childcareSheet` finds the entry it goes in. */
interface ChildcareRequest {
  mode: "childcare";
  monthly: number;
  requestKey: string;
}

/** "Saved" or "Entry deleted", with a count so the same words are read again. */
interface ToastState {
  message: string;
  count: number;
}

/** The page, the editor in place, or the setup wizard (for a first budget, or to add to one). */
type PageView = "budget" | "editing" | "wizardSetup" | "wizardAdd";

function Ready({
  data,
  links,
  onOpenAccounts,
  onOpenMortgage,
  onAddSalary,
  onOpenGuide,
  onMessage,
  openWizard,
  onWizardOpened,
  addRequest,
  onAddHandled,
}: {
  data: ReadyData;
  links: BudgetWebLinks;
  onOpenAccounts: () => void;
  onOpenMortgage: () => void;
  onAddSalary: () => void;
  onOpenGuide: (slug: LearnSlug) => void;
  /** A new toast or error sits at the top of the page: bring it into view (as the account form). */
  onMessage: () => void;
  openWizard: boolean;
  onWizardOpened?: () => void;
  addRequest?: string;
  onAddHandled?: () => void;
}) {
  const { page, saved, housingStatus, customCategories } = data;
  const addOwnEntry = useAddOwnEntry(page);
  // Saved figures shown offline (E12 S7): no Edit budget, no editor and no Breathing room
  // switches, since each writes; the notice above already says changes need a connection. Read
  // softly: tests render no shell. The what-if zone stays, as it sends nothing. A sheet already
  // open when the connection drops stays open with what was typed (E12 S7 follow-up).
  const shellOffline = useContext(ShellContext)?.offline ?? false;
  // Since 11 December 2026 an add or a change to a row is kept on the phone offline and sent on
  // reconnect, so Edit budget and the add sheet stay open offline; the wizard and deletes do not.
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = shellOffline && keepsEdits;
  const offline = shellOffline && !keepsEdits;
  const waiting = useWaitingRows();
  // Setting dates is behind its own area; dates already saved count and show whether it is on.
  // Never read (null) is off here: the server refuses new dates while the area is closed.
  const flags = useFeaturesRead({ enabled: !shellOffline });
  const canSetDates = flags.features?.includes("budgetDates") === true;
  // The person's own Breathing room target is not open yet, so never read hides it. The server still
  // takes one while the area is closed (DECISIONS, 22 Dec 2026).
  const showsTarget = flags.features?.includes("breathingRoomTarget") === true;
  const savedTarget = savedBreathingRoomTarget(useProfile({ enabled: !shellOffline }).data);
  const targetMonths = showsTarget ? savedTarget : null;
  const [chosenView, setView] = useState<PageView>("budget");
  const view =
    offline || (shellOffline && (chosenView === "wizardSetup" || chosenView === "wizardAdd"))
      ? "budget"
      : chosenView;
  // The shared budget (E34 C5): the switch shows only online, to a household member, and only on the
  // page itself, as the editor and the wizard are the person's own. The probe fails closed.
  const { membership } = useHouseholdMembership({
    enabled: !shellOffline && !flags.waiting,
    features: flags.features,
  });
  const [chosenMode, setMode] = useState<ViewMode>("me");
  const showSwitch = membership !== null && view === "budget";
  const household = showSwitch && chosenMode === "household" ? membership : null;
  const { markStep } = useChecklistMutations();
  const ukRules = useUkRules();
  // What the wizard matches common items on; a row with no name matches none.
  const savedRows = useMemo(
    () =>
      [...saved.values()].map((row) => ({
        name: row.name ?? "",
        category: row.category,
        isIncome: row.isIncome,
        linkKind: row.linkKind ?? null,
      })),
    [saved],
  );
  // A suggested entry from the wizard or the editor. The contract's create fields: the template's
  // own flags (`isDefault`) are web's only.
  const addSuggested: BudgetSetupWizardProps["onAddEntry"] = (
    { category, name, amount, frequency, isIncome, isEssential, linkKind },
    key,
  ) => addOwnEntry({ category, name, amount, frequency, isIncome, isEssential, linkKind }, key);
  const missingCommon = missingWizardCommonItems(savedRows, ukRules).length > 0;
  // Web's header button "Add common budget items" (only while some common item is missing, never
  // offline) is the page's own action in the quick actions plus menu ("On this page").
  usePageActions(
    missingCommon && !shellOffline && view === "budget" && !household && !page.isEmpty
      ? [
          {
            id: "add-common",
            label: CATEGORIES.addCommonItems,
            onPress: () => setView("wizardAdd"),
          },
        ]
      : [],
  );
  usePlusHeld(view === "wizardSetup" || view === "wizardAdd");
  const [chosenSheet, setSheet] = useState<Sheet | ChildcareRequest>(null);
  // Read from the rows as they are now, so an amount saved elsewhere is seen and never replaced.
  const sheet =
    chosenSheet?.mode === "childcare"
      ? childcareSheet(chosenSheet, saved, data.month)
      : chosenSheet;
  // The "Add an expense" quick action: each new request opens the add sheet once, unless a sheet is
  // already open; never offline. Adjusted during render, as the wizard request below.
  const [handledAdd, setHandledAdd] = useState<string | undefined>(undefined);
  if (addRequest !== undefined && addRequest !== handledAdd) {
    setHandledAdd(addRequest);
    if (!offline && sheet === null) {
      const requestKey = Crypto.randomUUID();
      const monthly = addRequest.startsWith(CHILDCARE_REQUEST_PREFIX)
        ? peekChildcareHandOver()
        : undefined;
      setSheet(
        monthly === undefined
          ? { mode: "add", category: ADD_EXPENSE_CATEGORY, requestKey }
          : { mode: "childcare", monthly, requestKey },
      );
    }
  }
  // Dropped from the route once taken, so the tab coming back never reopens the sheet.
  useEffect(() => {
    if (handledAdd !== undefined) {
      clearChildcareHandOver();
      onAddHandled?.();
    }
  }, [handledAdd, onAddHandled]);
  // Setup's "Finish and add common budget items" or Home's Budget card: once per param, never offline.
  // Decided during render (React's "adjusting state when a prop changes"), so no effect sets state.
  const [wizardRequest, setWizardRequest] = useState(false);
  if (openWizard !== wizardRequest) {
    setWizardRequest(openWizard);
    // Offline the wizard does not save, so the request is dropped rather than opening it later.
    if (openWizard && !shellOffline) {
      setView(page.isEmpty ? "wizardSetup" : "wizardAdd");
    }
  }
  // Clearing the param updates the parent, so it runs after commit, once per request.
  const wizardOpenedReported = useRef(false);
  useEffect(() => {
    if (!openWizard) {
      wizardOpenedReported.current = false;
      return;
    }
    if (wizardOpenedReported.current) {
      return;
    }
    wizardOpenedReported.current = true;
    onWizardOpened?.();
  }, [openWizard, onWizardOpened]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  useEffect(() => {
    if (toast || actionError) {
      onMessage();
    }
  }, [toast, actionError, onMessage]);
  const toasts = useRef(0);
  const say = (message: string) => {
    toasts.current += 1;
    setToast({ message, count: toasts.current });
  };

  return (
    <>
      {ukRules ? <TaxRatesStatusBanner rates={page.ratesContext} /> : null}
      {actionError ? <InlineAlert message={actionError} testID="budget-action-error" /> : null}
      {toast ? <Toast key={toast.count} message={toast.message} testID="budget-toast" /> : null}
      {showSwitch ? (
        <OptionList
          label={HOUSEHOLD_SWITCH.label}
          labelHidden
          variant="segmented"
          options={VIEW_OPTIONS}
          value={chosenMode}
          onChange={setMode}
          testID="budget-view-switch"
        />
      ) : null}
      {view === "wizardSetup" || view === "wizardAdd" ? (
        <BudgetSetupWizard
          mode={view === "wizardSetup" ? "setup" : "add"}
          ukRules={ukRules}
          entries={savedRows}
          housingPayment={page.housingPayment}
          onAddEntry={addSuggested}
          onComplete={() => {
            // As web's: the checklist step is marked, and a failed mark changes nothing here.
            markStep("budget", true).catch(() => undefined);
            setView("editing");
          }}
          onCancel={() => setView("budget")}
          makeKey={Crypto.randomUUID}
        />
      ) : view === "editing" ? (
        <>
          {page.isEmpty ? null : <Overview page={page} links={links} onAddSalary={onAddSalary} />}
          <Editor
            data={data}
            waiting={waiting}
            onEdit={(id, row) => setSheet({ mode: "edit", id, row })}
            onAdd={(category) =>
              setSheet({ mode: "add", category, requestKey: Crypto.randomUUID() })
            }
            onOpenWebsite={open(links.budget)}
            onFinish={() => setView("budget")}
            childCosts={{ entries: savedRows, onAdd: addSuggested, makeKey: Crypto.randomUUID }}
          />
        </>
      ) : household ? (
        <HouseholdView
          withName={household.withName}
          currenciesDiffer={household.currenciesDiffer}
        />
      ) : page.isEmpty ? (
        <EmptyState
          title={EMPTY.title}
          description={EMPTY.description}
          // The wizard writes, so offline it is not offered; the notice says changes need a connection.
          actions={
            shellOffline
              ? []
              : [
                  {
                    label: EMPTY.action,
                    variant: "primary",
                    onPress: () => setView("wizardSetup"),
                    testID: "budget-empty-action",
                  },
                ]
          }
          testID="budget-empty"
        />
      ) : (
        <>
          <Overview page={page} links={links} onAddSalary={onAddSalary} />
          <BudgetCategoryList
            rows={page.categories.map((row) => ({
              category: row.category,
              total: row.total,
              count: row.count,
              notSet: row.notSet,
              entries: row.entries.map(({ entry, figure, source }) => ({
                id: entry.id,
                name: entry.name,
                figure,
                source: rowNote(
                  linkedSourceText(source),
                  budgetDatesText(listedEntryDates(entry, saved.get(entry.id)), page.month),
                  waiting.has(entry.id),
                ),
              })),
            }))}
            goingOut={budgetGoingOutTotal(page.budget)}
            metaFor={(c) => (c === "housing" ? housingTenureLabel(housingStatus) : undefined)}
            linkFor={(c) =>
              c === "housing" && housingStatus === "mortgage" ? onOpenMortgage : undefined
            }
            onEditBudget={offline ? undefined : () => setView("editing")}
          />
          <DatedBudgetLines
            changes={page.changesAhead}
            upcoming={page.upcoming}
            ended={page.ended}
            month={page.month}
          />
          <BreathingRoom
            figure={isFigureKnown(page.monthsOfCover) ? page.monthsOfCover.value : null}
            drawOn={page.basis.drawOn.map(({ account, balance }) => ({
              id: account.id,
              name: account.name,
              balance,
            }))}
            spending={page.basis.spending.map((row) => ({
              id: row.entry.id,
              name: row.entry.name,
              category: row.entry.category,
              monthly: row.monthly,
              fixedReason: row.fixedReason,
              counted: row.counted,
            }))}
            counted={page.basis.counted}
            onViewSavings={onOpenAccounts}
            // The Essential switch lives in Edit budget only (choice D); offline nothing is edited.
            onEditEssentials={offline ? undefined : () => setView("editing")}
            targetMonths={targetMonths}
            target={
              showsTarget ? (
                <TargetSection page={page} months={targetMonths} offline={offline} />
              ) : null
            }
            whatIf={<Runway page={page} />}
          />
        </>
      )}
      {/* The same note for everyone in the UK, never triggered by their figures (advice policy R3,
          R4); not in the wizard, as on web. */}
      {ukRules &&
      flags.features?.includes("helpSignposts") &&
      view !== "wizardSetup" &&
      view !== "wizardAdd" ? (
        <LivingCostsHelp onOpenGuide={onOpenGuide} />
      ) : null}
      {/* The same line for everyone, never triggered by their figures (ruling 1, R3, R4).
          MoneyHelper is the UK's service, so it is left out elsewhere. */}
      {ukRules ? <DebtHelpLink /> : null}
      {/* Kept open when the connection drops, so what was typed is not lost; Save waits for it. */}
      <EntrySheet
        page={page}
        canSetDates={canSetDates}
        sheet={sheet}
        offline={offline}
        savesLater={savesLater}
        categories={categoryChoices(page.rowsEveryMonth, customCategories)}
        onClose={() => setSheet(null)}
        onDone={(message) => {
          setSheet(null);
          setActionError(null);
          say(message);
        }}
      />
    </>
  );
}

/** The person's own Breathing room target, worked out from the page's saved figure. */
function TargetSection({
  page,
  months,
  offline,
}: {
  page: ReadyData["page"];
  months: number | null;
  /** No connection and nothing kept to send later: Save waits. */
  offline: boolean;
}) {
  const save = useSaveProfile();
  const notSent = useNotSentNote(TARGET_ROWS);
  return (
    <BreathingRoomTarget
      months={months}
      basis={isFigureKnown(page.monthsOfCover) ? page.monthsOfCover.value : null}
      notSent={notSent}
      offline={offline}
      onSave={(breathingRoomTargetMonths) => save({ breathingRoomTargetMonths })}
    />
  );
}

/** Whose budget the page shows: the person's own (today's page) or the shared one. */
type ViewMode = "me" | "household";

const VIEW_OPTIONS = [
  { value: "me", label: HOUSEHOLD_SWITCH.me },
  { value: "household", label: HOUSEHOLD_SWITCH.household },
] as const satisfies ReadonlyArray<{ value: ViewMode; label: string }>;

/**
 * The Household view's read and write (E34 C5): `GET /household/budget` only while it is shown, and
 * the person's own line switches. A read that fails after an earlier one (the household ended, or
 * the backend's switch went off) drops what was held, the other person's lines included.
 */
function HouseholdView({
  withName,
  currenciesDiffer,
}: {
  withName: string | null;
  /** The two people use different currencies: no household figure is asked for or shown. */
  currenciesDiffer: boolean;
}) {
  // Read again on coming back to the page, where an account or the rent may have changed.
  const inFront = useScreenFocused();
  const read = useHouseholdBudget({ enabled: inFront && !currenciesDiffer });
  const shared = read.isError ? null : (read.data ?? null);
  const sharing = useHouseholdBudgetLineSharing(shared?.yours ?? []);
  return (
    <HouseholdBudget
      withName={withName}
      currenciesDiffer={currenciesDiffer}
      budget={shared}
      failed={read.isError}
      onRetry={read.retry}
      onLineShareChange={sharing.change}
      sharePending={sharing.pending}
      shareFailed={sharing.failure}
      testID="budget-household"
    />
  );
}

/**
 * Web's `BudgetOverview`: the hero and money in and going out, each with its working (W5). The
 * equation line is gone (owner, 3 Dec 2026): its sum is the left over figure's working.
 */
function Overview({
  page,
  links,
  onAddSalary,
}: {
  page: BudgetPageState;
  links: BudgetWebLinks;
  onAddSalary: () => void;
}) {
  const o = page.overview;
  const workings = isFigureKnown(page.budget) ? page.budget.value.workings : null;
  const heroWorking =
    o.heroFigure === null ? null : o.isShort ? workings?.shortfall : workings?.surplus;
  const safeToSpendWorking =
    o.subline === "safeToSpend" && isFigureKnown(page.safeToSpend)
      ? page.safeToSpend.value.working
      : null;
  const prompt =
    o.prompt?.kind === "refused"
      ? o.prompt.notice
      : o.prompt?.kind === "takeHomeNotSet" || o.prompt?.kind === "typedTakeHomeNotSet"
        ? OVERVIEW.takeHomeNotSet
        : o.prompt?.kind === "housingNotSet"
          ? OVERVIEW.housingNotSet
          : OVERVIEW.emptyPrompt;
  const action =
    o.prompt?.kind === "takeHomeNotSet"
      ? { label: OVERVIEW.addSalaryInApp, onPress: onAddSalary }
      : o.prompt?.kind === "typedTakeHomeNotSet"
        ? { label: OVERVIEW.addTakeHome, onPress: onAddSalary }
        : o.prompt?.kind === "housingNotSet"
          ? {
              // Web's link to the housing details, which set the profile's housing cost (S11).
              label: links.budget.exact ? OVERVIEW.addHousing : OPEN_FLUMP_WEBSITE,
              onPress: open(links.budget),
            }
          : null;
  const base =
    o.subline === "safeToSpend" && o.safeToSpendMonthly !== null
      ? safeToSpendLine(o.safeToSpendMonthly)
      : o.subline === "addSalary"
        ? OVERVIEW.addSalaryLine
        : o.subline === "addTakeHome"
          ? OVERVIEW.addTakeHomeLine
          : o.subline === "addEssentials"
            ? OVERVIEW.addEssentialsLine
            : null;
  // What the left over leaves out, said once beside the figure it changes.
  const subline = [base, o.leavesOut].filter(Boolean).join(" ") || null;
  return (
    <>
      <HeroFigure
        label={o.isShort ? OVERVIEW.short : OVERVIEW.leftOver}
        value={o.heroFigure}
        caption={subline}
        working={heroWorking}
        captionWorking={safeToSpendWorking}
        captionLabel={o.subline === "safeToSpend" ? SAFE_TO_SPEND_LABEL : undefined}
        emptyPrompt={prompt}
        emptyAction={
          action
            ? { label: action.label, onPress: action.onPress, testID: "budget-hero-action" }
            : undefined
        }
        testID="budget-hero"
      />
      {o.heroFigure !== null && (o.subline === "addSalary" || o.subline === "addTakeHome") ? (
        <Button
          label={o.subline === "addSalary" ? OVERVIEW.addSalaryInApp : OVERVIEW.addTakeHome}
          variant="link"
          size="sm"
          accessibilityRole="link"
          testID="budget-add-salary"
          onPress={onAddSalary}
        />
      ) : null}
      <KpiStrip
        items={
          o.supportingUnknown
            ? []
            : [
                {
                  key: "money-in",
                  label: OVERVIEW.moneyIn,
                  value: o.income,
                  caption: OVERVIEW.moneyInCaption,
                  working: workings?.income,
                },
                {
                  key: "going-out",
                  label: OVERVIEW.goingOut,
                  value: o.goingOut,
                  caption: OVERVIEW.goingOutCaption,
                  working: o.goingOut === null ? null : workings?.goingOut,
                },
                // Web's "Saved" card, shown only when the budget has savings (no £0 card).
                ...(o.saved !== null && o.saved > 0
                  ? [
                      {
                        key: "saved",
                        label: OVERVIEW.saved,
                        value: o.saved,
                        caption: OVERVIEW.savedCaption,
                        working: workings?.saved,
                      },
                    ]
                  : []),
              ]
        }
        emptyPrompt={OVERVIEW.supportingPrompt}
        testID="budget-figures"
      />
    </>
  );
}

/** The editor in place of the read view's lists, as web's "Edit budget". */
function Editor({
  data,
  waiting,
  onEdit,
  onAdd,
  onOpenWebsite,
  onFinish,
  childCosts,
}: {
  data: ReadyData;
  /** Rows with a change kept on this phone and not sent yet. */
  waiting: ReadonlySet<string>;
  onEdit: (id: string, row: AppBudgetEntry) => void;
  onAdd: (category: string) => void;
  onOpenWebsite: () => void;
  onFinish: () => void;
  childCosts: BudgetEditorProps["childCosts"];
}) {
  const { page, saved, customCategories } = data;
  // Taken once on opening, so a section never jumps while it is being filled in (web's rule).
  const [order] = useState(() =>
    editorSections(page.rowsEveryMonth, customCategories).map((s) => s.category),
  );
  const sections = useMemo((): Array<EditorSectionView> => {
    const now = editorSections(page.rowsEveryMonth, customCategories);
    const byCategory = new Map(now.map((s) => [s.category, s]));
    const categories = Array.from(new Set([...order, ...now.map((s) => s.category)]));
    return categories.map((category) => ({
      category,
      rows: (byCategory.get(category)?.rows ?? []).map((row) => {
        const own = editableRow(row, saved);
        const linked = "linked" in row && row.linked ? row.linked : null;
        const notSet = "notSet" in row && row.notSet === true;
        const typed = linked ? null : saved.get(row.id);
        return {
          id: row.id,
          name: row.name,
          // A saved row shows the amount in force as typed; a linked line its monthly figure, or
          // Not set.
          amount: notSet ? null : typed ? budgetAmountInMonth(typed, page.month) : row.amount,
          frequency: own ? own.frequency : row.frequency,
          editable: own !== null,
          note: rowNote(
            linked
              ? linkedSourceText(
                  page.categories.flatMap((c) => c.entries).find((e) => e.entry.id === row.id)
                    ?.source ?? null,
                )
              : null,
            savedDatesNote(row, saved.get(row.id), page.month),
            waiting.has(row.id),
          ),
        };
      }),
    }));
  }, [page, saved, customCategories, order, waiting]);
  return (
    <BudgetEditor
      sections={sections}
      onEdit={(id) => {
        const row = saved.get(id);
        if (row) {
          onEdit(id, row);
        }
      }}
      onAdd={onAdd}
      onOpenWebsite={onOpenWebsite}
      onFinish={onFinish}
      childCosts={childCosts}
    />
  );
}

/** Whether the phone asks for less motion: the sheet then appears without sliding. */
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

/**
 * The sheet for the childcare calculator's cost a month: a childcare entry with no amount yet is
 * filled in, else a new one is added beside what is there. The person checks and saves it.
 */
function childcareSheet(
  { monthly, requestKey }: ChildcareRequest,
  saved: ReadonlyMap<string, AppBudgetEntry>,
  month: string,
): Sheet {
  const { fill, entry, alreadyMonthly } = childcareBudgetPlan([...saved.values()], month);
  const cost = { amount: monthly, frequency: "monthly" } as const;
  const note = childcareBudgetNote(alreadyMonthly);
  return fill?.id
    ? { mode: "edit", id: fill.id, row: fill, prefill: { values: cost, note, key: requestKey } }
    : {
        mode: "add",
        category: entry.category,
        requestKey,
        prefill: {
          values: { ...cost, name: entry.name, isEssential: entry.isEssential },
          note,
          key: requestKey,
        },
      };
}

/** The add and edit form in a native sheet, with the delete confirmation. */
function EntrySheet({
  page,
  canSetDates,
  sheet: openSheet,
  offline,
  savesLater,
  categories,
  onClose,
  onDone,
}: {
  page: BudgetPageState;
  /** The dates area is open to this person. */
  canSetDates: boolean;
  sheet: Sheet;
  /** The connection dropped: the form stays with what was typed, and nothing is sent. */
  offline: boolean;
  /** Offline, and a save is kept on the phone to send on reconnect (11 December 2026). */
  savesLater: boolean;
  categories: ReadonlyArray<string>;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const writes = useBudgetWrites();
  const addOwnEntry = useAddOwnEntry(page);
  const reduceMotion = useReduceMotion();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Out of the dates and back to the entry, while they are open in the sheet.
  const [stepBack, setStepBack] = useState<(() => void) | null>(null);
  // The entry being saved: held until the save ends, as the save itself changes the rows.
  const [held, setHeld] = useState<Sheet>(null);
  const sheet = saving ? held : openSheet;
  // A new sheet starts with no error.
  const sheetKey = sheet
    ? (sheet.prefill?.key ?? (sheet.mode === "add" ? `add-${sheet.requestKey}` : sheet.id))
    : "";
  useEffect(() => {
    setError(null);
    setConfirming(false);
    setStepBack(null);
  }, [sheetKey]);

  const finish = (result: BudgetWriteResult, failed: string, message: string) => {
    setSaving(false);
    // The toast says what happened to this save, whatever the network: kept here, or done.
    if (result === "kept") {
      onDone(OFFLINE_EDITS.kept);
    } else if (result === "saved") {
      onDone(message);
    } else {
      setError(result === "conflict" ? EDITOR.conflict : failed);
    }
  };

  const sheetScroll = useRef<ScreenHandle>(null);
  const lastAdd = useRef<{ sheet: string; body: string; key: string } | null>(null);
  const save = async (values: ValidEntryValues) => {
    if (!sheet || offline) {
      return;
    }
    setHeld(sheet);
    setSaving(true);
    setError(null);
    const isIncome = values.category === "income";
    if (sheet.mode === "add") {
      const entry = {
        category: values.category,
        name: values.name,
        amount: values.amount,
        frequency: values.frequency,
        isIncome,
        isEssential: isIncome ? true : values.isEssential,
        ownership: "sole" as const,
        ...addedDates(values.dates),
      };
      // The same entry tried again keeps its key, so an add that landed but timed out is not made
      // twice; a changed entry is a new add with a new key (the backend refuses a key reused for a
      // different body, 422 idempotency_key_reused).
      const body = JSON.stringify(entry);
      const last = lastAdd.current;
      const key =
        last?.sheet !== sheetKey
          ? sheet.requestKey
          : last.body === body
            ? last.key
            : Crypto.randomUUID();
      lastAdd.current = { sheet: sheetKey, body, key };
      const result = await addOwnEntry(entry, key);
      finish(result, EDITOR.addFailed, EDITOR.saved);
      return;
    }
    // Moving into or out of the income category changes what an entry is, as web's add sets it.
    // An income entry saved in another category stays income when moved between spending ones.
    const wasIncome = sheet.row.isIncome === true;
    const stillIncome =
      values.category === "income" || (sheet.row.category !== "income" && wasIncome);
    const result = await writes.update(sheet.id, {
      name: values.name,
      // As with the dates: an amount not changed here is not put back over another device's.
      ...(values.amount !== sheet.row.amount && { amount: values.amount }),
      frequency: values.frequency,
      category: values.category,
      isEssential: stillIncome ? true : values.isEssential,
      ...(stillIncome !== wasIncome && { isIncome: stillIncome }),
      ...changedDates(values.dates, savedDates(sheet.row)),
    });
    finish(result, EDITOR.saveFailed, EDITOR.saved);
  };

  const remove = async () => {
    setConfirming(false);
    if (sheet?.mode !== "edit" || offline) {
      return;
    }
    setHeld(sheet);
    setSaving(true);
    setError(null);
    const result = await writes.remove(sheet.id);
    finish(result, EDITOR.deleteFailed, EDITOR.deleted);
  };

  const base: EntryValues | null = !sheet
    ? null
    : sheet.mode === "add"
      ? {
          name: "",
          amount: null,
          frequency: "monthly",
          category: sheet.category,
          isEssential: defaultEssential(sheet.category),
        }
      : {
          name: sheet.row.name ?? "",
          amount: sheet.row.amount,
          frequency: sheet.row.frequency,
          category: sheet.row.category,
          isEssential: sheet.row.isEssential === true,
          dates: savedDates(sheet.row),
        };
  const initial = base && { ...base, ...sheet?.prefill?.values };
  // A budget with nothing under Children yet does not list it, but this entry goes there.
  const choices =
    base && !categories.includes(base.category) ? [...categories, base.category] : categories;

  return (
    <SheetModal
      visible={sheet !== null}
      animationType={reduceMotion ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : onClose}
      onStepBack={stepBack ?? undefined}
    >
      {sheet && initial ? (
        <Screen testID="budget-entry-sheet" keyboardAware sheet ref={sheetScroll}>
          <BudgetEntryForm
            key={sheetKey}
            mode={sheet.mode}
            initial={initial}
            month={page.month}
            canSetDates={canSetDates}
            categories={choices}
            saving={saving}
            note={sheet.prefill?.note}
            error={error}
            offline={offline}
            savesLater={savesLater}
            onSave={(values) => void save(values)}
            onTry={() => setError(null)}
            checkAmount={budgetAmountProblem}
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onStep={(back) => {
              setStepBack(() => back);
              sheetScroll.current?.scrollToTop();
            }}
            onCancel={onClose}
            // Offline a delete still needs a connection, except of a row added offline and not
            // sent yet, which is then simply not sent.
            onDelete={
              savesLater && sheet.mode === "edit" && !isLocalRow(sheet.id)
                ? undefined
                : () => setConfirming(true)
            }
          />
          {sheet.mode === "edit" ? (
            <ConfirmDialog
              // Confirmed after the connection drops, it closes and sends nothing.
              visible={confirming}
              title={deleteTitle(sheet.row.name ?? "")}
              message={deleteMessage(
                sheet.row.name ?? "",
                budgetAmountInMonth(sheet.row, page.month),
                sheet.row.frequency,
              )}
              confirmLabel={EDITOR.deleteEntry}
              onConfirm={() => void remove()}
              onCancel={() => setConfirming(false)}
            />
          ) : null}
        </Screen>
      ) : null}
    </SheetModal>
  );
}

/**
 * The account forms' one check of a typed amount (a minus, text it cannot read, over the contract's
 * limit) in their words, for the budget entry form: the same rule and wording, not a copy.
 */
function budgetAmountProblem(value: number | null, text: string): string | null {
  const problem = amountProblem(value, text);
  return problem ? amountProblemMessage(problem, false) : null;
}

/** Web's `RunwayCalculator`: the what-if zone under the saved figure. Nothing in it is sent. */
function Runway({ page }: { page: BudgetPageState }) {
  const setup = page.runway;
  const [inputs, setInputs] = useState<RunwayScenarioInputs>({});
  const [lump, setLump] = useState<number | null>(null);
  const [cut, setCut] = useState<number | null>(null);
  const unreadable = useUnreadable({ lump, cut });
  const scenario: RunwayScenarioInputs = {
    ...inputs,
    severanceLump: lump ?? undefined,
    extraMonthlyCut: cut ?? undefined,
  };
  // The engine's illustration from the saved figure's own two numbers and what changed.
  const outcome = runwayIllustration(setup, scenario);
  const wording = outcome.months === null ? null : describeBreathingRoom(outcome.months);
  const emptyLabel = setup.saved ? RUNWAY.noEndDate : RUNWAY.notSet;
  const cover = outcome.months === null ? emptyLabel : breathingRoomPhrase(outcome.months);
  const included = { ...setup.defaultAccounts, ...(inputs.includedAccounts ?? {}) };
  const kept = { ...setup.defaultIncome, ...(inputs.keptIncome ?? {}) };
  const figure = wording ? `${wording.leadIn} ${wording.figure}` : emptyLabel;

  const reset = () => {
    setInputs({});
    setLump(null);
    setCut(null);
    unreadable.clear();
  };

  return (
    <ScenarioZone
      title={RUNWAY.title}
      intro={RUNWAY.intro}
      collapsible
      showLabel={RUNWAY.show}
      basis={setup.saved ? undefined : RUNWAY.basisUnsaved}
      summary={
        outcome.isModified
          ? runwaySummaryModified(cover)
          : setup.saved
            ? runwaySummarySaved(setup.saved.liquidCash, setup.saved.monthlyEssentials)
            : RUNWAY.summaryUnsaved
      }
      isModified={outcome.isModified}
      onReset={reset}
      announcement={outcome.isModified ? runwayAnnouncement(cover) : ""}
      testID="runway"
      result={
        <View accessible accessibilityLabel={runwayResultSpoken(figure, outcome.pool)}>
          <Text textStyle="label.md" color="secondary">
            {RUNWAY.result}
          </Text>
          <Text textStyle="heading.md" tabular testID="runway-outcome">
            {figure}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {BREATHING_ROOM.moneyToDrawOn}
          </Text>
          <Text textStyle="body.sm" tabular testID="runway-pool">
            {optionHint(outcome.pool, false)}
          </Text>
        </View>
      }
      extra={
        <CollapsibleDrawer
          label={RUNWAY.options}
          openLabel={RUNWAY.options}
          testID="runway-options"
        >
          {setup.poolAccounts.length > 0 ? (
            <View>
              <Text textStyle="label.md">{RUNWAY.accounts}</Text>
              {setup.poolAccounts.map(({ account, balance }) => (
                <Switch
                  key={account.id}
                  label={account.name}
                  hint={optionHint(balance, false)}
                  value={included[account.id] === true}
                  testID={`runway-account-${account.id}`}
                  onValueChange={(next) =>
                    setInputs((was) => ({
                      ...was,
                      includedAccounts: { ...(was.includedAccounts ?? {}), [account.id]: next },
                    }))
                  }
                />
              ))}
            </View>
          ) : null}
          {setup.otherIncome.length > 0 ? (
            <View>
              <Text textStyle="label.md">{RUNWAY.income}</Text>
              {setup.otherIncome.map(({ entry, monthly }) => (
                <Switch
                  key={entry.id}
                  label={entry.name}
                  hint={optionHint(monthly, true)}
                  value={kept[entry.id] === true}
                  testID={`runway-income-${entry.id}`}
                  onValueChange={(next) =>
                    setInputs((was) => ({
                      ...was,
                      keptIncome: { ...(was.keptIncome ?? {}), [entry.id]: next },
                    }))
                  }
                />
              ))}
            </View>
          ) : null}
        </CollapsibleDrawer>
      }
    >
      <FormField
        label={RUNWAY.lump}
        hint={RUNWAY.lumpHint}
        error={unreadable.has("lump") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={lump}
          onValueChange={unreadable.read("lump", (v) =>
            setLump(v === null ? null : clampRunwayLump(v)),
          )}
          accessibilityLabel={RUNWAY.lump}
          accessibilityHint={RUNWAY.lumpHint}
          testID="runway-lump"
        />
      </FormField>
      <FormField label={RUNWAY.cut} error={unreadable.has("cut") ? unreadableError("money") : null}>
        <CurrencyInput
          value={cut}
          onValueChange={unreadable.read("cut", (v) =>
            setCut(v === null ? null : clampRunwayCut(v)),
          )}
          accessibilityLabel={RUNWAY.cut}
          testID="runway-cut"
        />
      </FormField>
    </ScenarioZone>
  );
}

/** Under an entry's name: where a linked figure comes from, its dates, and "Not sent yet". */
function rowNote(
  source: string | null | undefined,
  dates: string | undefined,
  waiting: boolean,
): string | undefined {
  const note = source && dates ? `${source}. ${dates}` : source || dates;
  return rowNotes([note, waiting ? OFFLINE_EDITS.notSent : null]) ?? undefined;
}

/**
 * An entry's dates in words for the editor. Its amounts are the whole ones, as the figure beside
 * them is there; the read view's are at the person's share (`listedEntryDates`).
 */
function savedDatesNote(
  row: BudgetPageRow,
  saved: AppBudgetEntry | undefined,
  month: BudgetMonth,
): string | undefined {
  return budgetDatesText(
    { ...listedEntryDates(row, saved), ...(saved ? savedDates(saved) : null) },
    month,
  );
}

/** A saved row's dates, every part said. */
function savedDates(row: AppBudgetEntry): BudgetDatesValues {
  return {
    startMonth: row.startMonth ?? null,
    endMonth: row.endMonth ?? null,
    amountChanges: sortedAmountChanges(row.amountChanges ?? []),
  };
}

/** The dates of a new entry: only the ones it has, so an entry with none sends none. */
function addedDates({ startMonth, endMonth, amountChanges }: BudgetDatesValues) {
  return {
    ...(startMonth ? { startMonth } : null),
    ...(endMonth ? { endMonth } : null),
    ...(amountChanges.length > 0 ? { amountChanges } : null),
  };
}

/**
 * Only the dates that were changed here: a change kept offline, or sent again after another device
 * saved, then leaves the ones set there alone.
 */
function changedDates(next: BudgetDatesValues, was: BudgetDatesValues): Partial<BudgetDatesValues> {
  return {
    ...(next.startMonth === was.startMonth ? null : { startMonth: next.startMonth }),
    ...(next.endMonth === was.endMonth ? null : { endMonth: next.endMonth }),
    ...(JSON.stringify(next.amountChanges) === JSON.stringify(was.amountChanges)
      ? null
      : { amountChanges: next.amountChanges }),
  };
}

import {
  ACCOUNT_LINK,
  BREATHING_ROOM,
  BUDGET,
  budgetDatesText,
  CATEGORIES,
  deleteMessage,
  deleteTitle,
  EDITOR,
  EMPTY,
  HOUSING_FORM,
  housingFormWords,
  housingTenureLabel,
  linkedSourceText,
  OVERVIEW,
  optionHint,
  RUNWAY,
  runwayAnnouncement,
  runwayResultSpoken,
  runwaySummaryKept,
  runwaySummaryModified,
  runwaySummarySaved,
} from "@flump/copy/budget";
import { inPlaceOf, linkEntryTo, PARTLY_SAVED, usesSavedFigure } from "@flump/copy/budgetEdit";
import { childcareBudgetNote } from "@flump/copy/childcare";
import { HOUSEHOLD_SWITCH } from "@flump/copy/householdSwitch";
import { YEAR_PLAN } from "@flump/copy/yearPlan";
import { jointShareLabel } from "@flump/finance-engine/accounts";
import {
  applyBudgetEntryShare,
  BUDGET_ACCOUNT_LINK_CATEGORY,
  budgetAmountInMonth,
  breathingRoomPhrase,
  childcareBudgetPlan,
  clampRunwayCut,
  clampRunwayLump,
  describeBreathingRoom,
  isFigureKnown,
  linkedBudgetEntry,
  linkedBudgetSource,
  lineNowRepeating,
  isBudgetAccountLink,
  listedEntryDates,
  runwayIllustration,
  savedBreathingRoomTarget,
} from "@flump/finance-engine/budget";
import type {
  BudgetAccountLinkOffer,
  BudgetLinkOffer,
  BudgetMonth,
  RunwayScenarioInputs,
} from "@flump/finance-engine/budget";
import { budgetGoingOutTotal, missingWizardCommonItems } from "@flump/finance-engine/budget";
import type { LearnSlug } from "@repo/ui/learn";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { AccountLinkNotice } from "../../components/AccountLinkNotice/AccountLinkNotice";
import { AddCategoryForm } from "../../components/AddCategoryForm/AddCategoryForm";
import { BreathingRoom } from "../../components/BreathingRoom/BreathingRoom";
import { BreathingRoomChoices } from "../../components/BreathingRoomChoices/BreathingRoomChoices";
import { BreathingRoomTarget } from "../../components/BreathingRoomTarget/BreathingRoomTarget";
import { BudgetCategoryList } from "../../components/BudgetCategoryList/BudgetCategoryList";
import { BudgetEditor } from "../../components/BudgetEditor/BudgetEditor";
import type {
  BudgetEditorProps,
  EditorRowOffer,
  EditorSectionView,
} from "../../components/BudgetEditor/BudgetEditor";
import { BudgetEntryForm } from "../../components/BudgetEntryForm/BudgetEntryForm";
import type {
  EntryValues,
  ValidEntryValues,
} from "../../components/BudgetEntryForm/BudgetEntryForm";
import { BudgetLinkNotice } from "../../components/BudgetLinkNotice/BudgetLinkNotice";
import { BudgetSetupWizard } from "../../components/BudgetSetupWizard/BudgetSetupWizard";
import type { BudgetSetupWizardProps } from "../../components/BudgetSetupWizard/BudgetSetupWizard";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { DatedBudgetLines } from "../../components/DatedBudgetLines/DatedBudgetLines";
import { DebtHelpLink } from "../../components/DebtHelpLink/DebtHelpLink";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { savedOwnership } from "../../components/EntryOwnershipField/EntryOwnershipField";
import type { EntryOwnership } from "../../components/EntryOwnershipField/EntryOwnershipField";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HouseholdBudget } from "../../components/HouseholdBudget/HouseholdBudget";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { LinkedEntryForm } from "../../components/LinkedEntryForm/LinkedEntryForm";
import type { LinkedEntryValues } from "../../components/LinkedEntryForm/LinkedEntryForm";
import { ListRow } from "../../components/ListRow/ListRow";
import { LivingCostsHelp } from "../../components/LivingCostsHelp/LivingCostsHelp";
import { formatWholePounds } from "../../components/Money/Money";
import { OptionList } from "../../components/OptionList/OptionList";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { SheetWindow } from "../../components/SheetModal/SheetWindow";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { unreadableError, useUnreadable } from "../../components/ToolInputs/ToolInputs";
import { YearlyBills } from "../../components/YearlyBills/YearlyBills";
import { CHECK_IN } from "../../copy/checkIn";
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
  editorSections,
} from "../../features/budget/budgetModel";
import {
  addedBill,
  addedDates,
  changedBill,
  changedDates,
  savedDates,
} from "../../features/budget/entryDates";
import {
  linkedEntryView,
  linkedLineChanges,
  ownEntryFrom,
} from "../../features/budget/linkedEntry";
import type {
  LinkedLine,
  LinkedLineChanges,
  LinkedLineFacts,
  LinkedLinePages,
} from "../../features/budget/linkedEntry";
import { useAddOwnEntry, useKeepLinkedLine } from "../../features/budget/useAddOwnEntry";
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
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";

/** Where the "Add an expense" quick action opens the add sheet: everyday expenses. */
const ADD_EXPENSE_CATEGORY = "expenses";

/** The Budget tab sits under the tab header and above the tab bar, which pad the top and bottom. */
const TAB_EDGES = ["right", "left"] as const;

/** The same for the housing payment, which the housing line reads. */
const HOUSING_ROWS = [{ row: PROFILE_ROW, fields: ["monthlyHousingCost"] as const }];

/** The rows whose waiting change marks the Breathing room target "Not sent yet". */
const TARGET_ROWS = [{ row: PROFILE_ROW, fields: BREATHING_ROOM_TARGET_FIELDS }];

export interface BudgetProps {
  /** Sign out, offered by the terms screen. */
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  /** Opens the app's Accounts tab, where the savings accounts are listed (S6). */
  onOpenAccounts: () => void;
  /** Opens the app's Mortgage screen, which a mortgage holder's housing row leads to (S11). */
  onOpenMortgage: () => void;
  /** Opens an account's page, where a linked savings or debt line's amount is kept. */
  onOpenAccount: (id: string) => void;
  /** Opens the Pay tab's Edit pay details sheet so a person can add their salary. */
  onAddSalary: () => void;
  /** Opens a money guide in the app, from the "Help with living costs" note. */
  onOpenGuide: (slug: LearnSlug) => void;
  /** Opens the Year plan page; its card shows once that area is open. */
  onOpenYearPlan?: () => void;
  /**
   * Opened from Home's budget strip (`?setup=common`): the wizard opens once, for setup on an empty budget, otherwise to add the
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
  /** A link to one section (`/budget?show=breathing-room`): a fresh value opens it, scrolled to. */
  showRequest?: string;
  /** Called once the section is shown, so the route can forget the request. */
  onShown?: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * The Budget tab (E12 S10, plan 9.10b): web's Budget page for the same rows. The title, the rates
 * sentence, the overview (hero and its figures, each with its working), any saved figure the budget
 * lacks, where the money goes, Breathing room, the what-if zone, and the debt help line, in web's
 * order and words. "Edit budget" opens the editor in place, as web's, where every entry opens its
 * own form in a sheet. Every figure comes from the engine (`selectBudgetPageFromRows`, `runwayIllustration`).
 */
export function Budget({
  onSignOut,
  marketingOrigin,
  onOpenAccounts,
  onOpenMortgage,
  onOpenAccount,
  onAddSalary,
  onOpenGuide,
  onOpenYearPlan,
  openWizard = false,
  onWizardOpened,
  addRequest,
  onAddHandled,
  showRequest,
  onShown,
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
  const scroll = useRef<ScrollViewInstance>(null);
  const showAt = (y: number) => {
    scroll.current?.scrollTo({ y, animated: false });
    onShown?.();
  };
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
    if (showRequest !== undefined && notSetUp) {
      onShown?.();
    }
  }, [addRequest, showRequest, notSetUp, onAddHandled, onShown]);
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
    <Screen
      edges={TAB_EDGES}
      column="wide"
      testID="budget"
      onRefresh={onRefresh}
      ref={screenRef}
      scrollRef={scroll}
    >
      {/* The title is the header's page title (AppHeader); its line opens the page. */}
      <Text color="secondary">{BUDGET.subtitle}</Text>
      <Body
        data={data}
        skeleton={skeleton}
        onOpenAccounts={onOpenAccounts}
        onOpenMortgage={onOpenMortgage}
        onOpenAccount={onOpenAccount}
        onAddSalary={onAddSalary}
        onOpenGuide={onOpenGuide}
        onOpenYearPlan={onOpenYearPlan}
        onMessage={showMessages}
        openWizard={openWizard}
        onWizardOpened={onWizardOpened}
        addRequest={addRequest}
        onAddHandled={onAddHandled}
        showRequest={showRequest}
        onShowAt={showAt}
      />
    </Screen>
  );
}

function Body({
  data,
  skeleton,
  onOpenAccounts,
  onOpenMortgage,
  onOpenAccount,
  onAddSalary,
  onOpenGuide,
  onOpenYearPlan,
  onMessage,
  openWizard,
  onWizardOpened,
  addRequest,
  onAddHandled,
  showRequest,
  onShowAt,
}: {
  data: Exclude<BudgetDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  onOpenAccounts: () => void;
  onOpenMortgage: () => void;
  onOpenAccount: (id: string) => void;
  onAddSalary: () => void;
  onOpenGuide: (slug: LearnSlug) => void;
  onOpenYearPlan?: () => void;
  onMessage: () => void;
  openWizard: boolean;
  onWizardOpened?: () => void;
  addRequest?: string;
  onAddHandled?: () => void;
  showRequest?: string;
  /** The section asked for is laid out here, from the top of the page. */
  onShowAt: (y: number) => void;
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
      onOpenAccounts={onOpenAccounts}
      onOpenMortgage={onOpenMortgage}
      onOpenAccount={onOpenAccount}
      onAddSalary={onAddSalary}
      onOpenGuide={onOpenGuide}
      onOpenYearPlan={onOpenYearPlan}
      onMessage={onMessage}
      openWizard={openWizard}
      onWizardOpened={onWizardOpened}
      addRequest={addRequest}
      onAddHandled={onAddHandled}
      showRequest={showRequest}
      onShowAt={onShowAt}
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
  | {
      mode: "edit";
      id: string;
      row: AppBudgetEntry;
      prefill?: SheetPrefill;
      /** "Type my own figure" on a linked line: Save makes the entry the person's own. */
      unlinked?: ReturnType<typeof ownEntryFrom>;
    }
  | null;

/** The page's other forms, in the same sheet. */
type OtherSheet =
  /** A line whose figure is a saved fact, as it was when opened: a save can change the line. */
  | { mode: "linked"; line: LinkedLine; facts: LinkedLineFacts }
  /** The rent, or what is paid towards a household. */
  | { mode: "housing" }
  | { mode: "category" };

type OpenSheet = Exclude<Sheet, null> | OtherSheet;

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
  onOpenAccounts,
  onOpenMortgage,
  onOpenAccount,
  onAddSalary,
  onOpenGuide,
  onOpenYearPlan,
  onMessage,
  openWizard,
  onWizardOpened,
  addRequest,
  onAddHandled,
  showRequest,
  onShowAt,
}: {
  data: ReadyData;
  onOpenAccounts: () => void;
  onOpenMortgage: () => void;
  onOpenAccount: (id: string) => void;
  onAddSalary: () => void;
  onOpenGuide: (slug: LearnSlug) => void;
  onOpenYearPlan?: () => void;
  /** A new toast or error sits at the top of the page: bring it into view (as the account form). */
  onMessage: () => void;
  openWizard: boolean;
  onWizardOpened?: () => void;
  addRequest?: string;
  onAddHandled?: () => void;
  showRequest?: string;
  /** The section asked for is laid out here, from the top of the page. */
  onShowAt: (y: number) => void;
}) {
  const { page, saved, housingStatus, customCategories } = data;
  const writes = useBudgetWrites();
  const saveProfile = useSaveProfile();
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
  const housingWaiting = useNotSentNote(HOUSING_ROWS) !== null;
  // Setting dates is behind its own area; dates already saved count and show whether it is on.
  // Never read (null) is off here: the server refuses new dates while the area is closed.
  const flags = useFeaturesRead({ enabled: !shellOffline });
  const canSetDates = flags.features?.includes("budgetDates") === true;
  const canSetBills = flags.features?.includes("yearlyBills") === true;
  const showsBills =
    canSetBills ||
    [...saved.values()].some((row) => row.oneOff || (row.dueMonths ?? []).length > 0);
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
  const openEditor = () => {
    setChoosing(false);
    setView("editing");
  };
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
  const [chosenSheet, setSheet] = useState<Sheet | OtherSheet | ChildcareRequest>(null);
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
  // A link to Breathing room leaves the editor or the shared budget for the page that has it.
  const [handledShow, setHandledShow] = useState<string | undefined>(undefined);
  if (showRequest !== handledShow) {
    setHandledShow(showRequest);
    if (showRequest !== undefined) {
      setView("budget");
      setMode("me");
    }
  }
  // Dropped from the route once taken, so the tab coming back never reopens the sheet.
  useEffect(() => {
    if (handledAdd !== undefined) {
      clearChildcareHandOver();
      onAddHandled?.();
    }
  }, [handledAdd, onAddHandled]);
  // Home's Budget card: once per param, never offline.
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
    if (actionError) {
      onMessage();
    }
  }, [actionError, onMessage]);
  const toasts = useRef(0);
  const say = (message: string) => {
    toasts.current += 1;
    setActionError(null);
    setToast({ message, count: toasts.current });
  };
  /** Says how a change made straight from the page ended. */
  const report = (result: BudgetWriteResult, failed: string) => {
    if (result === "saved" || result === "kept") {
      say(result === "kept" ? OFFLINE_EDITS.kept : EDITOR.saved);
    } else {
      setToast(null);
      setActionError(result === "conflict" ? EDITOR.conflict : failed);
    }
  };

  // The person chose to put a saved figure in one of their entries' place: each entry that can
  // take it offers it, only while they are choosing.
  const [choosing, setChoosing] = useState(false);
  // One key for each saved figure added, so a try again after a lost answer adds it once.
  const linkKeys = useRef(new Map<string, string>());
  const addLinked = async (offer: BudgetLinkOffer) => {
    const key = linkKeys.current.get(offer.link) ?? Crypto.randomUUID();
    linkKeys.current.set(offer.link, key);
    const entry = linkedBudgetEntry(
      offer.link === "take_home" ? "take_home" : "housing",
      offer.kind,
    );
    const result = await writes.add(entry, key);
    report(result, EDITOR.addFailed);
    if (result === "saved" || result === "kept") {
      linkKeys.current.delete(offer.link);
    }
  };
  // "Keep my own figure" hides an offer for this visit: nothing is stored.
  const [keptRows, setKeptRows] = useState<ReadonlyArray<string>>([]);
  const accountOffers = offline
    ? []
    : page.accountLinkOffers.filter((offer) => !keptRows.includes(offer.rowId));
  const linkToAccount = async (offer: BudgetAccountLinkOffer) =>
    report(
      await writes.update(offer.rowId, {
        amount: 0,
        category: BUDGET_ACCOUNT_LINK_CATEGORY[offer.link],
        linkKind: offer.link,
        linkAccountId: offer.accountId,
      }),
      EDITOR.saveFailed,
    );
  /** What one of the person's own entries could read in place of its typed amount. */
  const offerFor = (row: BudgetPageRow): EditorRowOffer | undefined => {
    const accountOffer = accountOffers.find((offer) => offer.rowId === row.id);
    if (accountOffer) {
      return {
        label: ACCOUNT_LINK.link(accountOffer.accountName),
        name: linkEntryTo(row.name, accountOffer.accountName),
        onUse: () => linkToAccount(accountOffer),
      };
    }
    const offer = choosing
      ? page.linkOffers.find(({ rowIds }) => rowIds.includes(row.id))
      : undefined;
    if (!offer) {
      return undefined;
    }
    const atShare =
      offer.kind === "rent" && row.ownership === "joint"
        ? formatWholePounds(applyBudgetEntryShare(offer.monthly, row))
        : null;
    const label = usesSavedFigure(offer, formatWholePounds(offer.monthly), atShare);
    return {
      label,
      name: inPlaceOf(label, row.name),
      onUse: async () =>
        report(await writes.update(row.id, { amount: 0, linkKind: offer.link }), EDITOR.saveFailed),
    };
  };
  const linkNotice = offline ? null : (
    <BudgetLinkNotice
      offers={page.linkOffers}
      onAdd={addLinked}
      onChooseEntry={
        choosing && view === "editing"
          ? undefined
          : () => {
              setChoosing(true);
              setView("editing");
            }
      }
    />
  );
  const housingWords = housingFormWords(housingStatus, (data.monthlyHousingCost ?? 0) > 0);
  const overview = (
    <Overview
      page={page}
      onAddSalary={onAddSalary}
      housingAction={
        housingStatus === "mortgage"
          ? { label: OVERVIEW.addMortgagePayment, onPress: onOpenMortgage }
          : housingWords && !offline
            ? { label: housingWords.action, onPress: () => setSheet({ mode: "housing" }) }
            : null
      }
    />
  );
  const [editingChoices, setEditingChoices] = useState(false);

  return (
    <>
      {ukRules ? <TaxRatesStatusBanner rates={page.ratesContext} /> : null}
      {actionError ? <InlineAlert message={actionError} testID="budget-action-error" /> : null}
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          onInPage={onMessage}
          testID="budget-toast"
        />
      ) : null}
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
            openEditor();
          }}
          onCancel={() => setView("budget")}
          makeKey={Crypto.randomUUID}
        />
      ) : view === "editing" ? (
        <>
          {page.isEmpty ? null : overview}
          {linkNotice}
          <Editor
            data={data}
            waiting={waiting}
            housingWaiting={housingWaiting}
            offerFor={offerFor}
            onEdit={(id, row) => setSheet({ mode: "edit", id, row })}
            onEditLinked={(line) =>
              setSheet({
                mode: "linked",
                line,
                facts: {
                  stored: (line.linkedRowId && saved.get(line.linkedRowId)) || null,
                  housingStatus,
                  monthlyHousingCost: data.monthlyHousingCost,
                  accounts: data.accounts,
                  partnerMode: data.partnerMode,
                  ukRules,
                },
              })
            }
            onAdd={(category) =>
              setSheet({ mode: "add", category, requestKey: Crypto.randomUUID() })
            }
            onAddCategory={() => setSheet({ mode: "category" })}
            onRemoveCategory={async (category) =>
              report(
                await saveProfile({
                  customBudgetCategories: customCategories.filter((c) => c !== category),
                }),
                EDITOR.removeCategoryFailed,
              )
            }
            onFinish={() => setView("budget")}
            childCosts={{ entries: savedRows, onAdd: addSuggested, makeKey: Crypto.randomUUID }}
          />
        </>
      ) : household ? (
        <HouseholdView withName={household.withName} />
      ) : page.isEmpty ? (
        <ShownSection request={showRequest} onShowAt={onShowAt}>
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
        </ShownSection>
      ) : (
        <>
          {overview}
          {linkNotice}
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
                  [linkedSourceText(source)],
                  budgetDatesText(listedEntryDates(entry, saved.get(entry.id)), page.month),
                  waiting.has(entry.id) ||
                    ("linkedRowId" in entry && waiting.has(entry.linkedRowId ?? "")) ||
                    (housingWaiting && "linked" in entry && entry.linked === "housing"),
                ),
              })),
            }))}
            goingOut={budgetGoingOutTotal(page.budget)}
            metaFor={(c) => (c === "housing" ? housingTenureLabel(housingStatus) : undefined)}
            linkFor={(c) =>
              c === "housing" && housingStatus === "mortgage" ? onOpenMortgage : undefined
            }
            noticeFor={(category) => {
              const offer = accountOffers.find(({ rowCategory }) => rowCategory === category);
              return offer ? (
                <AccountLinkNotice
                  key={offer.rowId}
                  offer={offer}
                  onLink={() => linkToAccount(offer)}
                  onKeep={() => setKeptRows((was) => [...was, offer.rowId])}
                />
              ) : null;
            }}
            introFor={(category) =>
              category === "housing" && housingWords ? (
                <>
                  <Text textStyle="body.sm" color="secondary">
                    {housingWords.text}
                  </Text>
                  {offline ? null : (
                    <Button
                      label={housingWords.action}
                      variant="outline"
                      size="sm"
                      testID="budget-housing-edit"
                      onPress={() => setSheet({ mode: "housing" })}
                    />
                  )}
                </>
              ) : null
            }
            onEditBudget={offline ? undefined : openEditor}
          />
          {showsBills ? (
            <YearlyBills
              bills={page.bills}
              onAddMonths={
                canSetBills && !offline
                  ? (id) => {
                      const row = saved.get(id);
                      if (row) {
                        setSheet({ mode: "edit", id, row });
                      }
                    }
                  : undefined
              }
            />
          ) : null}
          {onOpenYearPlan && flags.features?.includes("yearPlan") ? (
            <Card padding="none">
              <ListRow
                label={YEAR_PLAN.title}
                details={[YEAR_PLAN.row]}
                tile={{ name: "calendar-days", tone: "rose" }}
                testID="budget-year-plan"
                onPress={onOpenYearPlan}
              />
            </Card>
          ) : null}
          <DatedBudgetLines
            changes={page.changesAhead}
            upcoming={page.upcoming}
            ended={page.ended}
            month={page.month}
          />
          <ShownSection request={showRequest} onShowAt={onShowAt}>
            <BreathingRoom
              figure={isFigureKnown(page.monthsOfCover) ? page.monthsOfCover.value : null}
              onViewSavings={onOpenAccounts}
              onEditChoices={
                offline || !isFigureKnown(page.monthsOfCover)
                  ? undefined
                  : () => setEditingChoices(true)
              }
              showRequest={showRequest}
              targetMonths={targetMonths}
              target={
                showsTarget ? (
                  <TargetSection page={page} months={targetMonths} offline={offline} />
                ) : null
              }
              whatIf={<Runway page={page} />}
            />
          </ShownSection>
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
      <BudgetSheets
        data={data}
        canSetBills={canSetBills}
        canSetDates={canSetDates}
        sheet={sheet}
        offline={offline}
        savesLater={savesLater}
        pages={{ income: onAddSalary, mortgage: onOpenMortgage, account: onOpenAccount }}
        onOpen={setSheet}
        onClose={() => setSheet(null)}
        onDone={(message) => {
          setSheet(null);
          say(message);
        }}
      />
      <ChoicesSheet
        data={data}
        visible={editingChoices}
        savesLater={savesLater}
        onClose={() => setEditingChoices(false)}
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
function HouseholdView({ withName }: { withName: string | null }) {
  // Read again on coming back to the page, where an account or the rent may have changed.
  const inFront = useScreenFocused();
  const read = useHouseholdBudget({ enabled: inFront });
  const shared = read.isError ? null : (read.data ?? null);
  const sharing = useHouseholdBudgetLineSharing(shared?.yours ?? []);
  return (
    <HouseholdBudget
      withName={withName}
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
 * Web's `BudgetOverview`: the hero and money in, going out and saved, each with its working (W5). The
 * equation line is gone (owner, 3 Dec 2026): its sum is the left over figure's working.
 */
function Overview({
  page,
  onAddSalary,
  housingAction,
}: {
  page: BudgetPageState;
  onAddSalary: () => void;
  /** Where the housing payment is added, or null where it cannot be from here. */
  housingAction: { label: string; onPress: () => void } | null;
}) {
  const o = page.overview;
  const workings = isFigureKnown(page.budget) ? page.budget.value.workings : null;
  const heroWorking =
    o.heroFigure === null ? null : o.isShort ? workings?.shortfall : workings?.surplus;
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
          ? housingAction
          : null;
  return (
    <>
      <HeroFigure
        label={o.isShort ? OVERVIEW.short : OVERVIEW.leftOver}
        value={o.heroFigure}
        caption={o.leavesOut}
        working={heroWorking}
        emptyPrompt={prompt}
        emptyAction={
          action
            ? { label: action.label, onPress: action.onPress, testID: "budget-hero-action" }
            : undefined
        }
        testID="budget-hero"
      />
      <KpiStrip
        items={
          o.supportingUnknown
            ? []
            : [
                {
                  key: "money-in",
                  label: OVERVIEW.moneyIn,
                  value: o.income,
                  working: workings?.income,
                },
                {
                  key: "going-out",
                  label: OVERVIEW.goingOut,
                  value: o.goingOut,
                  working: o.goingOut === null ? null : workings?.goingOut,
                },
                // Web's "Saved" card, shown only when the budget has savings (no £0 card).
                ...(o.saved !== null && o.saved > 0
                  ? [
                      {
                        key: "saved",
                        label: OVERVIEW.saved,
                        value: o.saved,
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
  housingWaiting,
  offerFor,
  onEdit,
  onEditLinked,
  onAdd,
  onAddCategory,
  onRemoveCategory,
  onFinish,
  childCosts,
}: {
  data: ReadyData;
  /** Rows with a change kept on this phone and not sent yet. */
  waiting: ReadonlySet<string>;
  /** The same for the housing payment. */
  housingWaiting: boolean;
  offerFor: (row: BudgetPageRow) => EditorRowOffer | undefined;
  onEdit: (id: string, row: AppBudgetEntry) => void;
  onEditLinked: (line: LinkedLine) => void;
  onAdd: (category: string) => void;
  onAddCategory: () => void;
  onRemoveCategory: (category: string) => Promise<void>;
  onFinish: () => void;
  childCosts: BudgetEditorProps["childCosts"];
}) {
  const { page, saved, customCategories } = data;
  // Taken once on opening, so a section never jumps while it is being filled in (web's rule).
  const [order] = useState(() =>
    editorSections(page.rowsEveryMonth, customCategories).map((s) => s.category),
  );
  const now = editorSections(page.rowsEveryMonth, customCategories);
  const byCategory = new Map(now.map((s) => [s.category, s]));
  const inUse = new Set(page.rowsEveryMonth.map((row) => row.category));
  const sections = Array.from(new Set([...order, ...now.map((s) => s.category)])).flatMap(
    (category): Array<EditorSectionView> => {
      const section = byCategory.get(category);
      if (!section) {
        return [];
      }
      return [
        {
          category,
          // Income in a category of the person's own is listed under Money in but still belongs to it.
          onRemove:
            customCategories.includes(category) && !inUse.has(category)
              ? () => onRemoveCategory(category)
              : undefined,
          rows: section.rows.map((row) => {
            const typed = row.linked ? undefined : saved.get(row.id);
            return {
              id: row.id,
              name: row.name,
              // A saved row shows the amount in force as typed; a linked line its monthly figure, or
              // Not set.
              amount: row.notSet
                ? null
                : typed
                  ? budgetAmountInMonth(typed, page.month)
                  : row.amount,
              frequency: typed?.frequency ?? row.frequency,
              oneOff: typed?.oneOff,
              note: rowNote(
                [
                  row.linked ? linkedSourceText(linkedBudgetSource(row, data.accounts)) : null,
                  typed ? jointShareLabel(savedOwnership(typed)) : null,
                ],
                savedDatesNote(row, typed, page.month),
                waiting.has(row.id) ||
                  waiting.has(row.linkedRowId ?? "") ||
                  (housingWaiting && row.linked === "housing"),
              ),
              offer: typed ? offerFor(row) : undefined,
            };
          }),
        },
      ];
    },
  );
  return (
    <BudgetEditor
      sections={sections}
      onEdit={(id) => {
        const line = page.rowsEveryMonth.find((row) => row.id === id);
        const row = saved.get(id);
        if (line?.linked) {
          onEditLinked(line);
        } else if (row) {
          onEdit(id, row);
        }
      }}
      onAdd={onAdd}
      onAddCategory={onAddCategory}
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

/** How a save from a sheet ended: what to say on the page, or why the sheet stays open. */
type SheetOutcome = { done: string } | { nothing: true } | { error: string };

/** The toast says what happened to this save, whatever the network: kept here, or done. */
const outcomeOf = (result: BudgetWriteResult, failed: string, done: string): SheetOutcome =>
  result === "saved" || result === "kept"
    ? { done: result === "kept" ? OFFLINE_EDITS.kept : done }
    : { error: result === "conflict" ? EDITOR.conflict : failed };

/** Names a sheet: its form starts afresh, with no error, when this changes. */
function sheetKeyOf(sheet: OpenSheet | null): string {
  if (!sheet) {
    return "";
  }
  switch (sheet.mode) {
    case "add":
      return sheet.prefill?.key ?? `add-${sheet.requestKey}`;
    case "edit":
      return sheet.prefill?.key ?? `${sheet.unlinked ? "own" : "edit"}-${sheet.id}`;
    case "linked":
      return `linked-${sheet.line.id}`;
    default:
      return sheet.mode;
  }
}

/** What each form in the sheet is given. */
interface SheetFormProps {
  data: ReadyData;
  /** The dates area is open to this person. */
  canSetDates: boolean;
  canSetBills: boolean;
  saving: boolean;
  error: string | null;
  /** The connection dropped: the form stays with what was typed, and nothing is sent. */
  offline: boolean;
  /** Offline, and a save is kept on the phone to send on reconnect (11 December 2026). */
  savesLater: boolean;
  /** Runs one save, the sheet held open until it ends. */
  send: (work: () => Promise<SheetOutcome>) => void;
  onTry: () => void;
  onInvalid: () => void;
  onStep: (back: (() => void) | null) => void;
  onClose: () => void;
}

/** The page's forms in one native sheet: an entry, a linked line, the housing payment, a category. */
function BudgetSheets({
  data,
  canSetBills,
  canSetDates,
  sheet: openSheet,
  offline,
  savesLater,
  pages,
  onOpen,
  onClose,
  onDone,
}: {
  data: ReadyData;
  canSetBills: boolean;
  canSetDates: boolean;
  sheet: OpenSheet | null;
  offline: boolean;
  savesLater: boolean;
  /** The pages a linked figure is kept on. The sheet closes first. */
  pages: LinkedLinePages;
  onOpen: (sheet: OpenSheet) => void;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const reduceMotion = useReduceMotion();
  // The sheet being saved: held until the save ends, as the save itself changes the rows.
  const [held, setHeld] = useState<OpenSheet | null>(null);
  const sheet = held ?? openSheet;
  const sheetKey = sheetKeyOf(sheet);
  const [failure, setFailure] = useState<{ sheet: string; message: string } | null>(null);
  // Out of the dates and back to the entry, while they are open in the sheet.
  const [stepBack, setStepBack] = useState<{ sheet: string; back: () => void } | null>(null);
  // Each opening starts clean, whichever sheet it is.
  if (!sheet && (stepBack || failure)) {
    setStepBack(null);
    setFailure(null);
  }
  const scroll = useRef<ScreenHandle>(null);
  const toTop = () => scroll.current?.scrollToTop();
  // iOS drops a sheet raised while this one slides away, and Income raises one: go once it is gone.
  const leaving = useRef<(() => void) | null>(null);
  const leaveFor = (go: () => void) => {
    onClose();
    if (Platform.OS === "ios") {
      leaving.current = go;
    } else {
      go();
    }
  };

  const send = async (work: () => Promise<SheetOutcome>) => {
    if (!sheet || offline || held) {
      return;
    }
    setHeld(sheet);
    setFailure(null);
    const outcome = await work();
    setHeld(null);
    if ("error" in outcome) {
      setFailure({ sheet: sheetKey, message: outcome.error });
    } else if ("done" in outcome) {
      onDone(outcome.done);
    } else {
      onClose();
    }
  };
  const form: SheetFormProps = {
    data,
    canSetBills,
    canSetDates,
    saving: held !== null,
    error: failure?.sheet === sheetKey ? failure.message : null,
    offline,
    savesLater,
    send: (work) => void send(work),
    onTry: () => setFailure(null),
    onInvalid: toTop,
    onStep: (back) => {
      setStepBack(back && { sheet: sheetKey, back });
      toTop();
    },
    onClose,
  };

  return (
    <SheetModal
      visible={sheet !== null}
      animationType={reduceMotion ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={held ? undefined : onClose}
      onStepBack={stepBack?.sheet === sheetKey ? stepBack.back : undefined}
      form={sheetKey}
      testID="budget-sheet"
      onShow={() => {
        leaving.current = null;
      }}
      onDismiss={() => {
        const go = leaving.current;
        leaving.current = null;
        go?.();
      }}
    >
      {sheet ? (
        <Screen testID="budget-entry-sheet" keyboardAware sheet ref={scroll}>
          {sheet.mode === "add" || sheet.mode === "edit" ? (
            <EntrySheet key={sheetKey} {...form} sheet={sheet} />
          ) : sheet.mode === "linked" ? (
            <LinkedLineSheet
              key={sheetKey}
              {...form}
              sheet={sheet}
              pages={{
                income: () => leaveFor(pages.income),
                mortgage: () => leaveFor(pages.mortgage),
                account: (id) => leaveFor(() => pages.account(id)),
              }}
              onTypeOwn={(id, row, unlinked) => onOpen({ mode: "edit", id, row, unlinked })}
            />
          ) : sheet.mode === "housing" ? (
            <HousingSheet key={sheetKey} {...form} />
          ) : (
            <CategorySheet key={sheetKey} {...form} />
          )}
        </Screen>
      ) : null}
    </SheetModal>
  );
}

/**
 * The key of an add. The same entry tried again keeps its key, so an add that landed but timed out
 * is not made twice; a changed entry is a new add with a new key (the backend refuses a key reused
 * for a different body, 422 idempotency_key_reused).
 */
function useAddKey(first: () => string): (entry: object) => string {
  const last = useRef<{ body: string; key: string } | null>(null);
  return (entry) => {
    const body = JSON.stringify(entry);
    if (last.current?.body !== body) {
      last.current = { body, key: last.current ? Crypto.randomUUID() : first() };
    }
    return last.current.key;
  };
}

/** Asks before an entry is deleted. */
function DeleteEntryDialog({
  name,
  amount,
  frequency,
  oneOff,
  visible,
  onConfirm,
  onCancel,
}: {
  name: string;
  /** The figure the entry shows, or null while it is not set. */
  amount: number | null;
  frequency: string;
  oneOff?: boolean;
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ConfirmDialog
      visible={visible}
      title={deleteTitle(name)}
      message={deleteMessage(name, amount, frequency, oneOff)}
      confirmLabel={EDITOR.deleteEntry}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

/** The add and edit form of the person's own entry, with the delete confirmation. */
function EntrySheet({
  sheet,
  data,
  send,
  onClose,
  ...form
}: SheetFormProps & { sheet: Extract<OpenSheet, { mode: "add" | "edit" }> }) {
  const { page, partnerMode, customCategories } = data;
  const writes = useBudgetWrites();
  const addOwnEntry = useAddOwnEntry(page);
  const keepLinkedLine = useKeepLinkedLine(page);
  const [confirming, setConfirming] = useState(false);
  const addKey = useAddKey(() => (sheet.mode === "add" ? sheet.requestKey : Crypto.randomUUID()));

  const add = async (values: ValidEntryValues) => {
    const isIncome = values.category === "income";
    const entry = {
      category: values.category,
      name: values.name,
      amount: values.amount,
      frequency: values.frequency,
      isIncome,
      isEssential: isIncome ? true : values.isEssential,
      ...(values.ownership ?? { ownership: "sole" as const }),
      ...addedDates(values.dates),
      ...addedBill(values),
    };
    return outcomeOf(await addOwnEntry(entry, addKey(entry)), EDITOR.addFailed, EDITOR.saved);
  };

  const update = async (
    { id, row, unlinked }: Extract<OpenSheet, { mode: "edit" }>,
    values: ValidEntryValues,
  ) => {
    // Moving into or out of the income category changes what an entry is, as web's add sets it.
    // An income entry saved in another category stays income when moved between spending ones.
    const wasIncome = row.isIncome === true;
    const stillIncome = values.category === "income" || (row.category !== "income" && wasIncome);
    const was = savedOwnership(row);
    // A line being unlinked is always given its owner: its figure is already the person's share,
    // so the share stored on the entry must go.
    const ownership = values.ownership ?? unlinked?.ownership;
    const changes = {
      name: values.name,
      // As with the dates: an amount not changed here is not put back over another device's. A
      // line being unlinked has a stored amount no one has read, so its figure is always sent.
      ...((unlinked || values.amount !== row.amount) && { amount: values.amount }),
      ...(unlinked && { linkKind: null, linkAccountId: null }),
      frequency: values.frequency,
      category: values.category,
      isEssential: stillIncome ? true : values.isEssential,
      ...(stillIncome !== wasIncome && { isIncome: stillIncome }),
      ...(ownership &&
        (unlinked ||
          ownership.ownership !== was.ownership ||
          ownership.sharePercent !== was.sharePercent) &&
        ownership),
      ...(row.oneOff && !values.oneOff
        ? values.dates
        : changedDates(values.dates, savedDates(row))),
      ...changedBill(values, row),
    };
    const repeating = lineNowRepeating({ ...row, isIncome: wasIncome }, changes);
    const unkept = repeating && (await keepLinkedLine(repeating));
    const result = unkept ?? (await writes.update(id, changes));
    return outcomeOf(result, EDITOR.saveFailed, EDITOR.saved);
  };

  const base: EntryValues =
    sheet.mode === "add"
      ? {
          name: "",
          amount: null,
          frequency: "monthly",
          category: sheet.category,
          isEssential: defaultEssential(sheet.category),
          ownership: partnerMode ? SOLE : undefined,
        }
      : {
          name: sheet.row.name ?? "",
          amount: sheet.row.amount,
          frequency: sheet.row.frequency,
          category: sheet.row.category,
          isEssential: sheet.row.isEssential === true,
          dates: savedDates(sheet.row),
          dueMonths: sheet.row.dueMonths,
          oneOff: sheet.row.oneOff,
          isIncome: sheet.row.isIncome,
          ...sheet.unlinked,
          ownership: ownershipAsked(
            sheet.unlinked?.ownership ?? savedOwnership(sheet.row),
            partnerMode,
          ),
        };
  // A budget with nothing under Children yet does not list it, but this entry goes there.
  const categories = categoryChoices(page.rowsEveryMonth, customCategories);
  const choices = categories.includes(base.category) ? categories : [...categories, base.category];

  return (
    <>
      <BudgetEntryForm
        {...form}
        mode={sheet.mode}
        initial={{ ...base, ...sheet.prefill?.values }}
        month={page.month}
        categories={choices}
        note={sheet.prefill?.note}
        onSave={(values) =>
          send(() => (sheet.mode === "add" ? add(values) : update(sheet, values)))
        }
        checkAmount={budgetAmountProblem}
        onCancel={onClose}
        // Offline a delete still needs a connection, except of a row added offline and not
        // sent yet, which is then simply not sent.
        onDelete={
          form.savesLater && sheet.mode === "edit" && !isLocalRow(sheet.id)
            ? undefined
            : () => setConfirming(true)
        }
      />
      {sheet.mode === "edit" ? (
        <DeleteEntryDialog
          visible={confirming}
          name={sheet.row.name ?? ""}
          amount={
            sheet.unlinked ? sheet.unlinked.amount : budgetAmountInMonth(sheet.row, page.month)
          }
          frequency={sheet.unlinked?.frequency ?? sheet.row.frequency}
          oneOff={sheet.row.oneOff}
          onConfirm={() => {
            setConfirming(false);
            send(async () =>
              outcomeOf(await writes.remove(sheet.id), EDITOR.deleteFailed, EDITOR.deleted),
            );
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

const SOLE: EntryOwnership = { ownership: "sole", sharePercent: null };

/** Whose an entry is, where the form asks: with partner sharing on, or for one already joint. */
const ownershipAsked = (saved: EntryOwnership, partnerMode: boolean) =>
  partnerMode || saved.ownership === "joint" ? saved : undefined;

/** A line whose figure is a saved fact: changed where that fact is kept, or made the person's own. */
function LinkedLineSheet({
  sheet: { line, facts },
  pages,
  data,
  send,
  onTypeOwn,
  onClose,
  ...form
}: SheetFormProps & {
  sheet: Extract<OpenSheet, { mode: "linked" }>;
  pages: LinkedLinePages;
  onTypeOwn: (id: string, row: AppBudgetEntry, own: ReturnType<typeof ownEntryFrom>) => void;
}) {
  const writes = useBudgetWrites();
  const saveProfile = useSaveProfile();
  const [confirming, setConfirming] = useState(false);
  const addKey = useAddKey(Crypto.randomUUID);
  const sent = useRef<LinkedLineChanges>({});
  const { stored } = facts;
  const storedId = stored?.id;

  const save = async (values: LinkedEntryValues): Promise<SheetOutcome> => {
    const { add, row, housing } = linkedLineChanges(line, facts, values, sent.current);
    if (add) {
      return outcomeOf(await writes.add(add, addKey(add)), EDITOR.addFailed, EDITOR.saved);
    }
    // Each part counts as sent only once its own request is made and Flump has not turned it down
    // for another device's change, which stores nothing.
    const result = row ? await writes.update(row.id, row.update) : null;
    if (row && result !== "conflict") {
      sent.current = { ...sent.current, row };
    }
    const entry = result && outcomeOf(result, EDITOR.saveFailed, EDITOR.saved);
    if (housing === undefined || (entry && "error" in entry)) {
      return entry ?? { nothing: true };
    }
    sent.current = { ...sent.current, housing };
    const payment = await saveHousingPayment(saveProfile, facts.housingStatus, housing);
    return entry && "error" in payment ? { error: PARTLY_SAVED } : payment;
  };

  return (
    <>
      <LinkedEntryForm
        {...form}
        view={linkedEntryView(line, facts, pages)}
        month={data.page.month}
        onSave={(values) => {
          form.onTry();
          send(() => save(values));
        }}
        checkAmount={(value, text) =>
          line.linked === "take_home"
            ? (budgetAmountProblem(value, text) ?? (value === null ? EDITOR.amountMissing : null))
            : housingAmountProblem(facts.housingStatus, value, text)
        }
        onCancel={onClose}
        onTypeOwn={
          stored && storedId
            ? () => onTypeOwn(storedId, stored, ownEntryFrom(line, stored))
            : undefined
        }
        onDelete={
          storedId && isBudgetAccountLink(line.linked) && (!form.savesLater || isLocalRow(storedId))
            ? () => setConfirming(true)
            : undefined
        }
      />
      {stored && storedId ? (
        <DeleteEntryDialog
          visible={confirming}
          name={line.name}
          amount={line.notSet ? null : line.amount}
          frequency="monthly"
          onConfirm={() => {
            setConfirming(false);
            send(async () =>
              outcomeOf(await writes.remove(storedId), EDITOR.deleteFailed, EDITOR.deleted),
            );
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

/** Someone who has not said how they pay for housing yet is asked for their rent (E32). */
const saveHousingPayment = async (
  saveProfile: ReturnType<typeof useSaveProfile>,
  housingStatus: string | null,
  monthlyHousingCost: number,
): Promise<SheetOutcome> =>
  outcomeOf(
    await saveProfile({
      ...(housingStatus === null && { housingStatus: "renting" as const }),
      monthlyHousingCost,
    }),
    HOUSING_FORM.saveFailed,
    EDITOR.saved,
  );

function housingAmountProblem(
  housingStatus: string | null,
  value: number | null,
  text: string,
): string | null {
  const allowZero = housingFormWords(housingStatus, true)?.allowZero === true;
  return (
    budgetAmountProblem(value, text) ??
    (value === null || (value === 0 && !allowZero) ? HOUSING_FORM.amountProblem(allowZero) : null)
  );
}

/** The rent, or what is paid towards a household: web's form under the housing row. */
function HousingSheet({ data, send, onClose, ...form }: SheetFormProps) {
  const saveProfile = useSaveProfile();
  const { housingStatus, monthlyHousingCost } = data;
  const [opened] = useState(monthlyHousingCost);
  const sent = useRef(false);
  const words = housingFormWords(housingStatus, (opened ?? 0) > 0);
  if (!words) {
    return null;
  }
  return (
    <LinkedEntryForm
      {...form}
      view={{
        title: words.action,
        source: words.saves,
        field: { label: words.field, hint: words.hint, initial: opened },
      }}
      month={data.page.month}
      onSave={({ amount }) => {
        form.onTry();
        if (amount !== undefined) {
          send(async () => {
            // An amount left as it was is not put back over another device's, unless a Save that
            // failed here may have stored another.
            if (amount === opened && housingStatus !== null && !sent.current) {
              return { nothing: true };
            }
            sent.current = true;
            return saveHousingPayment(saveProfile, housingStatus, amount);
          });
        }
      }}
      checkAmount={(value, text) => housingAmountProblem(housingStatus, value, text)}
      onCancel={onClose}
      testID="housing-form"
    />
  );
}

/** A category of the person's own. */
function CategorySheet({
  data: { page, customCategories },
  saving,
  error,
  offline,
  savesLater,
  send,
  onClose,
}: SheetFormProps) {
  const saveProfile = useSaveProfile();
  return (
    <AddCategoryForm
      existing={["income", ...categoryChoices(page.rowsEveryMonth, customCategories)]}
      onAdd={(category) =>
        send(async () =>
          outcomeOf(
            await saveProfile({ customBudgetCategories: [...customCategories, category] }),
            EDITOR.addCategoryFailed,
            EDITOR.saved,
          ),
        )
      }
      onCancel={onClose}
      saving={saving}
      error={error}
      offline={offline}
      savesLater={savesLater}
    />
  );
}

/** What Breathing room counts. Each change is saved at once, so the sheet has nothing to lose. */
function ChoicesSheet({
  data: { page, saved, choices },
  visible,
  savesLater,
  onClose,
}: {
  data: ReadyData;
  visible: boolean;
  savesLater: boolean;
  onClose: () => void;
}) {
  const reduceMotion = useReduceMotion();
  const writes = useBudgetWrites();
  const saveProfile = useSaveProfile();
  const scroll = useRef<ScreenHandle>(null);
  /** The saved entry behind a line: its own, or the one a linked line stands in for. */
  const savedIdOf = (entry: BudgetPageRow) =>
    [entry.id, "linkedRowId" in entry ? entry.linkedRowId : undefined].find(
      (id): id is string => id !== undefined && saved.has(id),
    );
  return (
    <SheetWindow
      visible={visible}
      animationType={reduceMotion ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onLinkClose={onClose}
    >
      <Screen testID="breathing-room-choices-sheet" sheet ref={scroll}>
        <BreathingRoomChoices
          spending={page.basis.spending.map(({ entry, monthly, fixedReason }) => {
            const id = savedIdOf(entry);
            return {
              id: entry.id,
              name: entry.name,
              category: entry.category,
              monthly,
              fixedReason,
              isEssential: entry.isEssential === true,
              onChange: id ? (isEssential) => writes.update(id, { isEssential }) : null,
            };
          })}
          accounts={page.basis.drawOn.map(({ account, balance }) => ({
            id: account.id,
            name: account.name,
            balance,
          }))}
          // An income line still waiting to be sent gets its lasting id when it is, so it is offered then.
          income={page.basis.income.flatMap(({ entry, monthly }) =>
            isLocalRow(entry.id) ? [] : [{ id: entry.id, name: entry.name, monthly }],
          )}
          excludedAccountIds={choices.excludedAccountIds}
          keptIncomeIds={choices.keptIncomeIds}
          onSaveExcluded={(breathingRoomExcludedAccountIds) =>
            saveProfile({ breathingRoomExcludedAccountIds })
          }
          onSaveKept={(breathingRoomKeptIncomeIds) => saveProfile({ breathingRoomKeptIncomeIds })}
          onDone={onClose}
          onFailed={() => scroll.current?.scrollToTop()}
          savesLater={savesLater}
        />
      </Screen>
    </SheetWindow>
  );
}

/**
 * Brings a section into view when a link asks for it: once it is laid out, or at once when a fresh
 * request finds it already there.
 */
function ShownSection({
  request,
  onShowAt,
  children,
}: {
  request?: string;
  onShowAt: (y: number) => void;
  children: ReactNode;
}) {
  const top = useRef<number | null>(null);
  const show = () => {
    if (request !== undefined && top.current !== null) {
      onShowAt(top.current);
    }
  };
  return (
    <View
      testID="budget-shown-section"
      onLayout={(e) => {
        top.current = e.nativeEvent.layout.y;
        show();
      }}
    >
      {request === undefined ? null : <View key={request} onLayout={show} />}
      {children}
    </View>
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
  const [lump, setLump] = useState<number | null>(null);
  const [cut, setCut] = useState<number | null>(null);
  const unreadable = useUnreadable({ lump, cut });
  const scenario: RunwayScenarioInputs = {
    severanceLump: lump ?? undefined,
    extraMonthlyCut: cut ?? undefined,
  };
  // The engine's illustration from the saved figure's own two numbers and what changed.
  const outcome = runwayIllustration(setup, scenario);
  const wording = outcome.months === null ? null : describeBreathingRoom(outcome.months);
  const emptyLabel = setup.saved ? RUNWAY.noEndDate : RUNWAY.notSet;
  const cover = outcome.months === null ? emptyLabel : breathingRoomPhrase(outcome.months);
  const figure = wording ? `${wording.leadIn} ${wording.figure}` : emptyLabel;

  // With income kept, what is paid each month is the part savings cover.
  const keepsIncome = (setup.saved?.keptIncome ?? 0) > 0;
  const monthly = {
    label: keepsIncome ? RUNWAY.drawnAMonth : RUNWAY.spendingAMonth,
    amount: outcome.monthlyBurn,
  };

  const reset = () => {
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
            ? keepsIncome
              ? runwaySummaryKept(setup.saved.liquidCash, setup.saved.monthlyFromSavings)
              : runwaySummarySaved(setup.saved.liquidCash, setup.saved.monthlyEssentials)
            : RUNWAY.summaryUnsaved
      }
      isModified={outcome.isModified}
      onReset={reset}
      announcement={outcome.isModified ? runwayAnnouncement(cover) : ""}
      testID="runway"
      result={
        <View accessible accessibilityLabel={runwayResultSpoken(figure, outcome.pool, monthly)}>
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
          <Text textStyle="body.sm" color="secondary">
            {monthly.label}
          </Text>
          <Text textStyle="body.sm" tabular testID="runway-monthly">
            {optionHint(monthly.amount, false)}
          </Text>
        </View>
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
  facts: ReadonlyArray<string | null | undefined>,
  dates: string | undefined,
  waiting: boolean,
): string | undefined {
  const said = rowNotes(facts.map((fact) => fact ?? null));
  const note = said && dates ? `${said}. ${dates}` : (said ?? dates);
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

import {
  BudgetEntryListResponse,
  BudgetEntryResponse,
  DeleteBudgetEntryResponse,
} from "@flump/api-contract";
import {
  BUDGET,
  budgetDatesText,
  CATEGORIES,
  EDITOR,
  EMPTY,
  MORTGAGE_PAGE,
  WIZARD,
} from "@flump/copy/budget";
import {
  linkedBudgetEntry,
  lineNowRepeating,
  linkedLineToKeep,
  listedEntryDates,
  BUDGET_ACCOUNT_LINK_CATEGORY,
  budgetCategoryEntries,
  budgetGoingOutTotal,
  budgetLinesOutsideMonth,
  isSavingsCategory,
  budgetPageCategories,
  getUkTaxYearContext,
  isBudgetEmpty as isBudgetEmptyRows,
  PortfolioSnapshot,
  selectBudgetChangesAhead,
  STANDARD_BUDGET_CATEGORIES,
  takeHomeLeavesOut,
} from "@flump/finance-engine";
import type {
  BudgetAccountLinkOffer,
  BudgetLinkOffer,
  LinkedBudgetEntry,
} from "@flump/finance-engine";
import { getUkMonth } from "@flump/finance-engine/budget";
import { ListPlus } from "@flump/icons/web";
import {
  Button,
  DataList,
  DebtHelpLink,
  EmptyState,
  InlineAlert,
  Money,
  PageBody,
  PageHeader,
  TaxRatesStatusBanner,
  useOptionalToast,
  useWhenChanged,
} from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { clearChildcareHandOver, peekChildcareHandOver } from "~/features/budget/childcareHandOver";
import { AccountLinkNotice } from "~/features/budget/components/AccountLinkNotice/AccountLinkNotice";
import {
  fetchAddCategoryModal,
  fetchedAddCategoryModal,
} from "~/features/budget/components/AddCategoryModal/addCategoryModalFile";
import { BreathingRoom } from "~/features/budget/components/BreathingRoom/BreathingRoom";
import { BreathingRoomChoicesDialog } from "~/features/budget/components/BreathingRoomChoicesDialog/BreathingRoomChoicesDialog";
import {
  fetchBreathingRoomChoicesForm,
  fetchedBreathingRoomChoicesForm,
} from "~/features/budget/components/BreathingRoomChoicesForm/breathingRoomChoicesFormFile";
import type { BreathingRoomTargetPartProps } from "~/features/budget/components/BreathingRoomTargetPart/BreathingRoomTargetPart";
import { BudgetCategoryList } from "~/features/budget/components/BudgetCategoryList/BudgetCategoryList";
import {
  fetchBudgetEditor,
  fetchedBudgetEditor,
} from "~/features/budget/components/BudgetEditor/budgetEditorFile";
import { BudgetLinkNotice } from "~/features/budget/components/BudgetLinkNotice/BudgetLinkNotice";
import { BudgetOverview } from "~/features/budget/components/BudgetOverview/BudgetOverview";
import type { BudgetPaymentsProps } from "~/features/budget/components/BudgetPayments/BudgetPayments";
import {
  fetchBudgetSetupWizard,
  fetchedBudgetSetupWizard,
} from "~/features/budget/components/BudgetSetupWizard/budgetSetupWizardFile";
import { fetchChildcareEntryDialog } from "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile";
import type { ChildcareEntryDialogComponent } from "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile";
import { DatedBudgetLines } from "~/features/budget/components/DatedBudgetLines/DatedBudgetLines";
import { GoingOutShareLabel } from "~/features/budget/components/GoingOutShareLabel/GoingOutShareLabel";
import { goingOutShareWithAmount } from "~/features/budget/components/GoingOutShareLabel/GoingOutShareLabel.styles";
import { RunwayCalculator } from "~/features/budget/components/RunwayCalculator/RunwayCalculator";
import type { YearlyBillsProps } from "~/features/budget/components/YearlyBills/YearlyBills";
import { linkedSourceText, pageBudgetEntries } from "~/features/budget/linkedEntries";
import type { LinkableAccount } from "~/features/budget/linkedEntries";
import { HouseholdViewWait } from "~/features/household/components/HouseholdViewWait/HouseholdViewWait";
import { LazyHouseholdViewSwitch } from "~/features/household/components/LazyHouseholdViewSwitch/LazyHouseholdViewSwitch";
import { useHouseholdView } from "~/features/household/hooks/useHouseholdView";
import {
  HousingDetails,
  housingTenureLabel,
} from "~/features/housing/components/HousingDetails/HousingDetails";
import type { HousingTenure } from "~/features/housing/components/HousingDetails/HousingDetails";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import type { FromPlan } from "~/features/plans/components/PlanUseDialog/PlanUseDialog";
import { usePlanUse } from "~/features/plans/hooks/usePlanUse";
import { useAddParam } from "~/hooks/useAddParam";
import { useSaidNotSaved } from "~/hooks/useExample";
import { useLateComponent } from "~/hooks/useLateComponent";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.budget";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { CONFLICT_MESSAGE, isConflict, versionEtag } from "~/services/conflict";
import { getCategoryLabel } from "~/types/budget";
import type { BudgetEntry } from "~/types/budget";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { isFeatureOn } from "~/utils/rollout";
import { clearRunwaySettings } from "~/utils/runwayStorage";
import type { RunwayScenario } from "~/utils/runwayStorage";

/**
 * The page shows the budget, the budget with its entries editable in place (E16 round 3), or the
 * wizard in its place: first-time setup on an empty budget, or adding common items to one that has
 * entries (the onboarding seed rows, say).
 */
type BudgetView = "budget" | "editing" | "wizard";

/**
 * `?setup=common` opens the wizard once on load, at the same address as the phone. It
 * carries no money: on an empty budget it opens first-time setup, otherwise "add common items".
 */
const SETUP_PARAM = "setup";
const SETUP_COMMON = "common";

/**
 * Leaves out the keys the backend accepts and ignores on budget-entry writes (`isPrimaryIncome`
 * and `isDefault` are server-owned, `contractEndDate` has no column), so they are never sent.
 */
function writableEntryFields<T extends Partial<BudgetEntry>>(entry: T) {
  const {
    isPrimaryIncome: _primary,
    isDefault: _default,
    contractEndDate: _end,
    ...fields
  } = entry;
  return fields;
}

/* Parts of the page behind areas that are off by default, so the page's first load carries none
   of them (W1 G11). If a file can't be fetched, the page goes without that part. */
const nothing = { default: () => null };
const LivingCostsHelp = lazy<FC>(() =>
  import("~/features/budget/components/LivingCostsHelp/LivingCostsHelp").then(
    (module) => ({ default: module.LivingCostsHelp }),
    () => nothing,
  ),
);
const BreathingRoomTargetPart = lazy<FC<BreathingRoomTargetPartProps>>(() =>
  import("~/features/budget/components/BreathingRoomTargetPart/BreathingRoomTargetPart").then(
    (module) => ({ default: module.BreathingRoomTargetPart }),
    () => nothing,
  ),
);
const BudgetPayments = lazy<FC<BudgetPaymentsProps>>(() =>
  import("~/features/budget/components/BudgetPayments/BudgetPayments").then(
    (module) => ({ default: module.BudgetPayments }),
    () => nothing,
  ),
);
const YearlyBills = lazy<FC<YearlyBillsProps>>(() =>
  import("~/features/budget/components/YearlyBills/YearlyBills").then(
    (module) => ({ default: module.YearlyBills }),
    () => nothing,
  ),
);

/* The Household view (E34 C5), only for someone in a household. */
const loadHouseholdView = () =>
  import("~/features/household/components/HouseholdBudgetView/HouseholdBudgetView").then(
    (module) => module.HouseholdBudgetView,
  );

/** A stable empty list, so a missing loader value never reads as new rows on every render. */
const NO_ENTRIES: Array<BudgetEntry> = [];

const BudgetContainer: FC = () => {
  const {
    accounts = [],
    accountDetails = [],
    budgetEntries = NO_ENTRIES,
    userProfile,
    householdBudget = null,
    planUse: planUseRequest = null,
  } = useLoaderData<typeof loader>();
  const household = useHouseholdView(loadHouseholdView);

  const { updateProfile, markChecklistStep } = useUserProfile();
  const ukRules = useUkRules();
  const features = useRolloutFeatures();
  // Setting dates is behind its own area; dates already saved count and show whether it is on.
  const canSetDates = isFeatureOn(features, "budgetDates");
  const canSetBills = features?.includes("yearlyBills") === true;
  // Unknown flags (null) count as off: the note stays hidden until the owner opens it.
  const showLivingCostsHelp = ukRules && features?.includes("helpSignposts") === true;
  // The person's own Breathing room target. Unread flags (null) hide it: it is not open yet.
  const showsTarget = features?.includes("breathingRoomTarget") === true;
  const [month] = useState(() => getUkMonth(new Date()));

  const [view, setView] = useState<BudgetView>("budget");
  /**
   * True once the person asked to replace one of their entries with a saved figure ("Replace one
   * of your entries instead"). Only then do entries offer "Use your take-home pay" (or rent): the
   * engine cannot tell which row is pay (rows carry no income type and a name decides nothing), so
   * an offer on every row in plain editing put it on self-employed and rental income too (owner,
   * 10 Dec 2026).
   */
  const [choosingEntry, setChoosingEntry] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // Fixed when the wizard opens, so saving amounts part way through never switches its mode.
  const [wizardMode, setWizardMode] = useState<"setup" | "add">("setup");
  const [searchParams, setSearchParams] = useSearchParams();
  // The one category whose entries are open in the list (E16 PR 5: rows open their entries).
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [entries, setEntries] = useState<Array<BudgetEntry>>(budgetEntries);
  useWhenChanged(budgetEntries, () => setEntries(budgetEntries));
  // Each write reloads saved data (audit slice 8, L63): the hero, the Dashboard and the next page
  // read the saved lines, and the list follows the reloaded rows.
  const revalidator = useRevalidator();
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const {
    Late: CategoryForm,
    open: openLateCategoryForm,
    isSlow: isCategoryFormSlow,
  } = useLateComponent(fetchedAddCategoryModal, fetchAddCategoryModal);
  const lateChoicesForm = useLateComponent(
    fetchedBreathingRoomChoicesForm,
    fetchBreathingRoomChoicesForm,
  );
  // Only a form's own failure to open: any other message stays.
  const showOpenFailed = (failed: boolean) =>
    setActionError((shown) =>
      failed ? WIZARD.openFailed : shown === WIZARD.openFailed ? null : shown,
    );
  const openAddCategory = () => {
    showOpenFailed(false);
    openLateCategoryForm(
      () => setIsAddCategoryOpen(true),
      () => setActionError(WIZARD.openFailed),
    );
  };

  // The person's own categories: the saved list, read from the profile so it follows every reload,
  // then those only an entry named when the page opened, which stay once their last entry goes.
  const [entryCategories, setEntryCategories] = useState<Array<string>>(() =>
    budgetEntries.map((e) => e.category).filter((c) => !STANDARD_BUDGET_CATEGORIES.includes(c)),
  );
  const savedCategories: Array<string> | undefined = userProfile?.customBudgetCategories;
  const customCategories = useMemo(
    () => Array.from(new Set([...(savedCategories ?? []), ...entryCategories])),
    [savedCategories, entryCategories],
  );

  // Saves of the list run one at a time, each from the list the one before it left, so two quick
  // changes never undo each other.
  const latestCategories = useRef(savedCategories);
  useEffect(() => {
    latestCategories.current = savedCategories;
  }, [savedCategories]);
  const categoryWrites = useRef<Promise<unknown>>(Promise.resolve());
  const saveCategories = (change: (saved: Array<string>) => Array<string>): Promise<void> => {
    const write = categoryWrites.current.then(async () => {
      const customBudgetCategories = change(latestCategories.current ?? []);
      await updateProfile({ customBudgetCategories });
      latestCategories.current = customBudgetCategories;
    });
    categoryWrites.current = write.catch(() => undefined);
    return write;
  };

  // A category an entry moves into (a line linked to a debt moves to "debt") shows too, without
  // being saved as a custom category of its own.
  const allCategories = useMemo(
    () => budgetPageCategories(customCategories, entries),
    [customCategories, entries],
  );

  // The estimate's inputs (a lump sum, a spending reduction) are session-only: held here, cleared on reload, never saved and never read by the hero or strip.
  const [runwayScenario, setRunwayScenario] = useState<RunwayScenario | null>(null);
  const runwayStepMarked = useRef(false);
  const handleScenarioChange = (next: RunwayScenario) => {
    setRunwayScenario(next);
    if (!runwayStepMarked.current) {
      runwayStepMarked.current = true;
      markChecklistStep("runway", true).catch(() => {});
    }
  };

  // Older versions saved an account preference in the browser; it no longer feeds any figure.
  useEffect(() => {
    clearRunwaySettings();
  }, []);

  // Normalize accountDetails to support both snake_case and camelCase
  const normalizedAccountDetails = useMemo(() => {
    return accountDetails.map((d) => ({
      ...d,
      account_id: d.account_id || d.accountId,
      month: Number(d.month) || 0,
      year: Number(d.year) || 0,
      value: Number(d.value ?? d.balance ?? 0),
    }));
  }, [accountDetails]);

  const snapshot = useMemo(
    () => new PortfolioSnapshot(accounts, accountDetails),
    [accounts, accountDetails],
  );

  // Rows as saved (whole balance, ownership kept). The runway builds its own PortfolioSnapshot,
  // which applies a joint share once; rows already at share would be shared twice (JO-2).
  const accountsWithBalances = accounts;
  // Names and types for the savings and debt lines linked to an account (audit slice 5).
  const linkableAccounts = useMemo<Array<LinkableAccount>>(
    () =>
      accounts.map((a: { id?: unknown; name?: unknown; type?: unknown }) => ({
        id: String(a.id ?? ""),
        name: typeof a.name === "string" ? a.name : "",
        type: typeof a.type === "string" ? a.type : "",
      })),
    [accounts],
  );

  // Housing saved on this page, laid over the loader profile until the next load (E32).
  const [savedHousing, setSavedHousing] = useState<{
    housingStatus: Exclude<HousingTenure, null>;
    monthlyHousingCost: number;
  } | null>(null);
  const pictureProfile = useMemo(
    () => (savedHousing ? { ...(userProfile ?? {}), ...savedHousing } : userProfile),
    [userProfile, savedHousing],
  );

  // The same engine builder the loaders use, run on the live entries so an edit updates every
  // figure on this page at once (E23 section 2).
  const picture = useMemo(
    () =>
      buildWorkspacePicture({
        userProfile: pictureProfile,
        accounts,
        accountDetails,
        budgetEntries: entries,
      }),
    [pictureProfile, accounts, accountDetails, entries],
  );
  // The rows the page lists: saved rows with the linked take-home and housing rows in place, so a
  // row and the figures it adds to agree (owner items 7 and 33b).
  const pageEntries = useMemo(() => pageBudgetEntries(entries, picture), [entries, picture]);
  // Every line whatever its dates: the editor lists them all, and an item that has ended or not
  // started is still in the budget.
  const everyMonthEntries = useMemo(
    () => pageBudgetEntries(entries, { budgetRows: picture.budgetRowsEveryMonth }),
    [entries, picture],
  );
  const outsideMonth = useMemo(
    () => budgetLinesOutsideMonth(entries, picture.budgetRowsEveryMonth, month),
    [entries, picture, month],
  );
  const showsBills =
    canSetBills || entries.some((entry) => entry.oneOff || (entry.dueMonths ?? []).length > 0);
  const changesAhead = useMemo(
    () => selectBudgetChangesAhead(picture.budgetRowsEveryMonth, month),
    [picture, month],
  );
  // What each share of going out is a share of: the figure the "Going out" card shows.
  const goingOut = budgetGoingOutTotal(picture.budget);
  const linkedEntries = useMemo(
    () => everyMonthEntries.filter((e) => e.linked),
    [everyMonthEntries],
  );
  // What Breathing room counts, as saved on the profile (B14): the engine hands back the choices
  // it worked the figure out with. With no figure yet (no essential spending) there is nothing
  // to change, so the edit button is not offered.
  const breathingRoomChoices =
    picture.monthsOfCover.status === "known" ? picture.monthsOfCover.value.choices : null;

  // Housing cost shows once: as the housing row in "Where your money goes". The row names the
  // tenure, and opening it says where the saved figure lives, or links to the mortgage page
  // (E16 R2-6).
  const housingStatus = (pictureProfile?.housingStatus ?? null) as HousingTenure;

  const handleSaveHousing = async (monthly: number) => {
    // Someone who has not said yet is asked for their rent, as before (E32).
    const update = {
      housingStatus: housingStatus ?? ("renting" as const),
      monthlyHousingCost: monthly,
    };
    await updateProfile(update);
    setSavedHousing(update);
  };

  // "Add your take-home pay of £X" (or rent): a new entry linked to the saved figure, beside the
  // person's own entries. Its stored amount is £0 and never read.
  const addLinkedEntry = (offer: Pick<BudgetLinkOffer, "link" | "kind">) =>
    addSavedFigureEntry(
      linkedBudgetEntry(offer.link === "take_home" ? "take_home" : "housing", offer.kind),
    );
  const addSavedFigureEntry = (entry: LinkedBudgetEntry) =>
    addEntry({ ...entry, isPrimaryIncome: false, notes: null, isDefault: false });

  // A linked row stores £0 and reads its figure from a saved fact, so it is a budget line whatever
  // its stored amount. With no saved rows at all the budget is empty, saved facts or not, so a new
  // person still gets the setup wizard.
  const isBudgetEmpty = useMemo(() => isBudgetEmptyRows(entries), [entries]);

  const {
    Late: Wizard,
    open: openLateWizard,
    isSlow: isWizardSlow,
  } = useLateComponent(fetchedBudgetSetupWizard, fetchBudgetSetupWizard);
  const {
    Late: Editor,
    open: openLateEditor,
    isSlow: isEditorSlow,
  } = useLateComponent(fetchedBudgetEditor, fetchBudgetEditor);
  const saidNotSaved = useSaidNotSaved();
  const openWizard = () => {
    if (saidNotSaved()) {
      return;
    }
    setActionError(null);
    openLateWizard(
      () => {
        setWizardMode(isBudgetEmpty ? "setup" : "add");
        setView("wizard");
      },
      () => setActionError(WIZARD.openFailed),
    );
  };

  // ?setup=common opens the wizard once per visit, like the mortgage page's ?tool=, then is taken
  // out of the address (other params kept) so a reload does not open it again.
  const setupParam = searchParams.get(SETUP_PARAM);
  const handledSetupParam = useRef(false);
  // The latest openWizard, so the effect below runs on the param alone.
  const openWizardRef = useRef(openWizard);
  openWizardRef.current = openWizard;
  useEffect(() => {
    if (setupParam !== SETUP_COMMON || handledSetupParam.current) {
      return;
    }
    handledSetupParam.current = true;
    openWizardRef.current();
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(SETUP_PARAM);
        return next;
      },
      // Same page: clearing the parameter never moves the reader.
      { replace: true, preventScrollReset: true },
    );
  }, [setupParam, setSearchParams]);

  // "?add=1" (the phone quick action "Add a budget expense") opens the editor with the everyday
  // expenses add row open (the first spending section if there is none). Each request is a new
  // number, so a request made while the editor is already open opens the row too. The other ways
  // into the editor set it back to 0. An empty budget has no editor yet: the wizard opens.
  const [addRequest, setAddRequest] = useState(0);
  // What to focus once the editor is on the page, or gone from it. In an effect, not on the next frame: when the
  // editor's file arrives late, a frame can come before React has drawn it.
  const focusAfterSwitch = useRef<string | null>(null);
  useEffect(() => {
    if (view !== "wizard" && focusAfterSwitch.current !== null) {
      document
        .querySelector<HTMLElement>(focusAfterSwitch.current)
        ?.focus({ preventScroll: false });
      focusAfterSwitch.current = null;
    }
  }, [view, choosingEntry]);

  /** Every way into the editor: at once when its file is here, or when it arrives. */
  const showEditor = (onOpen: () => void) => {
    if (saidNotSaved()) {
      return;
    }
    setActionError(null);
    openLateEditor(
      () => {
        onOpen();
        setView("editing");
      },
      () => setActionError(WIZARD.openFailed),
    );
  };
  // The childcare calculator's cost a month, handed over in memory: its own form opens, filled in.
  const [childcareMonthly, setChildcareMonthly] = useState<number | null>(null);
  // The form's file, fetched when a cost arrives.
  const [ChildcareForm, setChildcareForm] = useState<ChildcareEntryDialogComponent | null>(null);
  useEffect(() => {
    if (childcareMonthly === null) {
      return;
    }
    clearChildcareHandOver();
    let isCurrent = true;
    fetchChildcareEntryDialog().then(
      (component) => {
        if (isCurrent) {
          setChildcareForm(() => component);
        }
      },
      () => {
        if (isCurrent) {
          setActionError(WIZARD.openFailed);
          setChildcareMonthly(null);
        }
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [childcareMonthly]);
  const planUse = usePlanUse(planUseRequest, () => setActionError(WIZARD.openFailed));
  useAddParam(() => {
    const handedOver = peekChildcareHandOver();
    if (handedOver !== undefined) {
      setChildcareMonthly(handedOver);
      return;
    }
    if (isBudgetEmpty) {
      openWizard();
      return;
    }
    showEditor(() => {
      setChoosingEntry(false);
      setAddRequest((request) => request + 1);
    });
  });

  // The saved entries as of the last write, so adds made one after another (before a re-render)
  // see each other.
  const savedEntriesRef = useRef(entries);
  savedEntriesRef.current = entries;

  const addEntry = async (
    entry: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt"> & FromPlan,
    idempotencyKey?: string,
    quiet = false,
  ) => {
    try {
      const created = await apiFetch("/budget-entries", {
        method: "POST",
        body: writableEntryFields(entry),
        schema: BudgetEntryResponse,
        idempotencyKey,
      });
      setActionError(null);
      savedEntriesRef.current = [...savedEntriesRef.current, created];
      setEntries((prev) => [...prev, created]);
      void revalidator.revalidate();
    } catch (error) {
      if (!quiet) {
        setActionError(EDITOR.addFailed);
      }
      // A lost answer may hide a saved row: read the list again so it is not offered twice.
      void revalidator.revalidate();
      throw error;
    }
  };

  // An entry the person adds themselves (editor add row, wizard). Where it would take the place of
  // the take-home or housing line Flump adds, that line is saved first so it stays
  // (`linkedLineToKeep`). A figure typed over that line replaces it, so it is saved alone.
  const keepLinkedLine = async (entry: Parameters<typeof linkedLineToKeep>[0]) => {
    const kept = linkedLineToKeep(
      entry,
      savedEntriesRef.current,
      {
        takeHome: picture.takeHome,
        housingPayment: picture.housingPayment,
        everyMonth: picture.budgetRowsEveryMonth,
      },
      month,
    );
    if (kept) {
      await addSavedFigureEntry(kept);
    }
  };

  const addOwnEntry = async (
    entry: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt"> & FromPlan,
    options?: { replacesLinkedLine?: boolean; idempotencyKey?: string; quiet?: boolean },
  ) => {
    const housingSaved =
      entry.linkKind === "housing" &&
      savedEntriesRef.current.find(({ linkKind }) => linkKind === "housing");
    if (housingSaved) {
      await updateEntry(housingSaved.id, { paymentDay: entry.paymentDay });
      return;
    }
    if (!options?.replacesLinkedLine) {
      await keepLinkedLine(entry);
    }
    await addEntry(entry, options?.idempotencyKey, options?.quiet);
  };

  const updateEntry = async (id: string, update: Partial<BudgetEntry> & FromPlan) => {
    try {
      const current = savedEntriesRef.current.find((e) => e.id === id);
      const repeating = lineNowRepeating(current, update);
      if (repeating) {
        await keepLinkedLine(repeating);
      }
      const updated = await apiFetch(`/budget-entries/${id}`, {
        method: "PATCH",
        body: writableEntryFields(update),
        schema: BudgetEntryResponse,
        ifMatch: versionEtag(current?.updatedAt),
      });
      setActionError(null);
      savedEntriesRef.current = savedEntriesRef.current.map((e) => (e.id === id ? updated : e));
      setEntries((prev) => prev.map((e) => (e.id === id ? updated : e)));
      void revalidator.revalidate();
    } catch (error) {
      setActionError(isConflict(error) ? CONFLICT_MESSAGE : EDITOR.saveFailed);
      // 412: the row changed elsewhere since it was loaded. Reload the rows so the next try sends
      // the current version; the editor keeps what was typed because the save rejects.
      if (isConflict(error)) {
        await apiFetchAll("/budget-entries", { schema: BudgetEntryListResponse })
          .then((rows) => {
            savedEntriesRef.current = rows;
            setEntries(rows);
          })
          .catch(() => undefined);
      }
      throw error;
    }
  };

  // The Essential flag in Breathing room's dialog is the saved entry's own, written as Edit budget
  // writes it. A linked line writes the saved row behind it; a line with none cannot change there.
  const essentialSaverFor = (entry: BudgetEntry) => {
    const savedId = [entry.id, entry.linkedRowId].find(
      (id) => id !== undefined && entries.some((e) => e.id === id),
    );
    return savedId === undefined
      ? null
      : (isEssential: boolean) => updateEntry(savedId, { isEssential });
  };

  /** Resolves `false` when the delete failed and the row was kept. */
  const deleteEntry = async (id: string): Promise<boolean> => {
    try {
      await apiFetch(`/budget-entries/${id}`, {
        method: "DELETE",
        schema: DeleteBudgetEntryResponse,
        allowEmpty: true,
      });
    } catch {
      // Keep the row: the server still has it.
      setActionError(EDITOR.deleteFailed);
      return false;
    }
    setActionError(null);
    setEntries((prev) => prev.filter((e) => e.id !== id));
    void revalidator.revalidate();
    return true;
  };

  // Entries that match an account's monthly saving or payment (audit slice 5): each gets a quiet
  // note offering a one-tap link. "Keep my own figure" hides the note for this visit only; nothing
  // is stored, and nothing is linked unless the person taps.
  const [keptOffers, setKeptOffers] = useState<Array<string>>([]);
  const accountLinkOffers = useMemo(
    () => picture.budgetAccountLinkOffers.filter((o) => !keptOffers.includes(o.rowId)),
    [picture.budgetAccountLinkOffers, keptOffers],
  );
  const toastApi = useOptionalToast();

  // The note's buttons go away with it, so focus moves to the category row it sat under (UX A3).
  const focusCategoryRow = (category: string) => {
    const slug =
      category
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, "-")
        .replaceAll(/^-|-$/g, "") || "category";
    requestAnimationFrame(() =>
      (
        document.getElementById(`budget-category-${slug}`) ??
        document.getElementById("budget-group-other") ??
        document.querySelector<HTMLElement>("#budget-upcoming button")
      )?.focus(),
    );
  };

  const keepOwnFigure = (offer: BudgetAccountLinkOffer) => {
    setKeptOffers((prev) => (prev.includes(offer.rowId) ? prev : [...prev, offer.rowId]));
    focusCategoryRow(offer.rowCategory);
  };

  // Links the entry to the account: it moves to the line's category (Savings or Debt) and stores
  // no amount of its own, so the account's monthly amount is the one figure, counted once.
  const linkToAccount = async (offer: BudgetAccountLinkOffer) => {
    const category = BUDGET_ACCOUNT_LINK_CATEGORY[offer.link];
    await updateEntry(offer.rowId, {
      amount: 0,
      category,
      linkKind: offer.link,
      linkAccountId: offer.accountId,
    });
    toastApi?.toast({ title: EDITOR.saved });
    focusCategoryRow(category);
  };

  // At most one quiet note per category (AGENTS.md section 3); the next shows once this one is
  // answered.
  const renderAccountLinkNotices = (category: string) => {
    const offer = accountLinkOffers.find((o) => o.rowCategory === category);
    if (!offer) {
      return null;
    }
    return (
      <AccountLinkNotice
        key={offer.rowId}
        offer={offer}
        onKeep={() => keepOwnFigure(offer)}
        onLink={() => linkToAccount(offer)}
      />
    );
  };

  const handleWizardComplete = async () => {
    await markChecklistStep("budget", true);
    setView("budget");
  };

  /**
   * "Edit budget" opens the editor in place, below the hero, so on a phone it starts below the
   * fold. Focus moves to its heading and scrolls it into view (phone audit P33, UX A3).
   */
  /**
   * "Replace one of your entries instead": entries now offer the saved figure. Focus moves to the
   * first entry's offer, since the button pressed is gone once choosing.
   */
  const chooseEntry = () => {
    showEditor(() => {
      setChoosingEntry(true);
      setAddRequest(0);
      focusAfterSwitch.current = '[id^="budget-editor-use-link-"]';
    });
  };

  const openEditor = () => {
    showEditor(() => {
      setChoosingEntry(false);
      setAddRequest(0);
      focusAfterSwitch.current = "#budget-editor-heading";
    });
  };

  const addMonths = (id: string) => {
    showEditor(() => {
      setChoosingEntry(false);
      setAddRequest(0);
      focusAfterSwitch.current = `[id="budget-editor-${id}-months-btn"]`;
    });
  };

  /** The pressed button goes with the editor, so focus returns to the page's edit or set-up button. */
  const finishEditing = () => {
    focusAfterSwitch.current = "#where-money-goes-edit-btn, #add-suggested-defaults-btn";
    setView("budget");
  };

  const handleAddCategory = async (catName: string) => {
    const trimmed = catName.trim().toLowerCase();
    if (!trimmed) {
      return;
    }

    // One save, the profile's own, so its version moves with it. A failed one rejects, so the form
    // says so and keeps the name typed.
    try {
      await saveCategories((saved) => Array.from(new Set([...saved, trimmed])));
    } catch (error) {
      throw new Error(isConflict(error) ? CONFLICT_MESSAGE : EDITOR.addCategoryFailed, {
        cause: error,
      });
    }
    setActionError(null);
    setOpenCategory(trimmed);
  };

  const handleDeleteCategory = async (catToDelete: string) => {
    try {
      await saveCategories((saved) => saved.filter((c) => c !== catToDelete));
    } catch (error) {
      // A refused save (changed somewhere else) has already said so in a toast: once is enough.
      setActionError(isConflict(error) ? null : EDITOR.removeCategoryFailed);
      return;
    }
    setActionError(null);
    setEntryCategories((prev) => prev.filter((c) => c !== catToDelete));
    if (openCategory === catToDelete) {
      setOpenCategory(null);
    }
  };

  // Under an entry's name: where a linked figure comes from, then its dates. The saved row holds
  // the later amounts; the page's row holds only this month's.
  const entryNote = (entry: BudgetEntry): string | undefined => {
    const dates = budgetDatesText(
      listedEntryDates(
        entry,
        entries.find((e) => e.id === entry.id),
      ),
      month,
    );
    const source = linkedSourceText(entry, linkableAccounts);
    return source && dates ? `${source}. ${dates}` : (source ?? dates);
  };

  const renderEntries = (category: string) => (
    <>
      {category === "housing" && (
        <HousingDetails
          housingStatus={housingStatus}
          savedAmount={pictureProfile?.monthlyHousingCost ?? null}
          onSave={handleSaveHousing}
        />
      )}
      {/* Read only: entries are edited in place with "Edit budget" (E16 round 3). */}
      <DataList
        items={budgetCategoryEntries(category, pageEntries).map(({ entry: e, figure }) =>
          // A linked line whose saved fact is not set shows "Not set", never £0, and says why;
          // the housing details above, the mortgage page or the account's page is where it is
          // added.
          figure.kind === "notSet"
            ? {
                id: e.id,
                label: e.name,
                secondary: entryNote(e),
                value: null,
                valueProps: { size: "sm" as const },
              }
            : // Every entry shows its figure and its share of going out (owner, 20 Dec 2026).
              {
                id: e.id,
                label: e.name,
                secondary: entryNote(e),
                valueDisplay: (
                  <span className={goingOutShareWithAmount()}>
                    <GoingOutShareLabel
                      // Savings are not going out, so they carry no share of it (3B).
                      goingOut={isSavingsCategory(category) ? null : goingOut}
                      id={`budget-entry-share-${e.id}`}
                      monthly={figure.monthly}
                    />
                    <Money fractionDigits={0} size="sm" value={figure.monthly} />
                  </span>
                ),
              },
        )}
        label={`${getCategoryLabel(category)} entries`}
        noun={{ one: "entry", other: "entries" }}
      />
    </>
  );

  const ratesContext = useMemo(() => getUkTaxYearContext(), []);
  // The page's main action, decided once: on "Where your money goes" from md, before "Edit
  // budget", and in the header on a phone. A saved budget is edited from that section (owner
  // item 30); the wizard lists common costs to tick (never touching saved entries). An empty page has none: its empty state holds the one way in (phone audit P52).
  const addCommonItemsAction: Array<PageAction> | undefined =
    view === "budget" && !isBudgetEmpty
      ? [
          {
            id: "add-common-items-btn",
            label: CATEGORIES.addCommonItems,
            icon: ListPlus,
            onSelect: openWizard,
          },
        ]
      : undefined;

  const savedProfile: unknown = userProfile;
  const targetPart = (part: BreathingRoomTargetPartProps["part"]) =>
    showsTarget ? (
      <Suspense fallback={null}>
        <BreathingRoomTargetPart
          figure={picture.monthsOfCover}
          onSave={updateProfile}
          part={part}
          profile={savedProfile}
        />
      </Suspense>
    ) : null;

  // In both views: a change or the wizard can still be under way when the person switches.
  const notices = (
    <>
      {actionError && <InlineAlert tone="danger">{actionError}</InlineAlert>}
      {(isWizardSlow || isEditorSlow || isCategoryFormSlow || lateChoicesForm.isSlow) && (
        <InlineAlert tone="info">{WIZARD.opening}</InlineAlert>
      )}
    </>
  );

  const householdSwitch =
    householdBudget && view === "budget" ? (
      <LazyHouseholdViewSwitch
        opening={household.opening}
        value={household.mode}
        onChange={household.changeMode}
      />
    ) : null;

  // Read only, so it stands in for the page's own view alone: the editor and the wizard stay Me.
  if (householdBudget && household.mode === "household" && view === "budget") {
    return (
      <PageBody>
        <PageHeader
          titleAside={<PageHelp page="budget" />}
          illustration="onboarding"
          subtitle={BUDGET.subtitle}
          title={BUDGET.title}
        />
        {/* The same place as in the page's own view, so a switch by keyboard keeps the focus. */}
        {householdSwitch}
        {notices}
        {household.View ? (
          <household.View data={householdBudget} />
        ) : (
          <HouseholdViewWait failed={household.failed} onRetry={household.retry} />
        )}
      </PageBody>
    );
  }

  return (
    <PageBody>
      <PageHeader
        titleAside={<PageHelp page="budget" />}
        pageActions={addCommonItemsAction}
        // The page icon, empty or filled in; the empty state has none, so one is in view.
        illustration="onboarding"
        subtitle={BUDGET.subtitle}
        title={BUDGET.title}
      />

      {householdSwitch}

      {ukRules ? <TaxRatesStatusBanner {...ratesContext} /> : null}

      {notices}

      {view === "wizard" && Wizard ? (
        <Wizard
          entries={entries}
          mode={wizardMode}
          monthlyTakeHome={
            picture.takeHome.status === "known" ? picture.takeHome.value.monthly : null
          }
          takeHomeNotice={
            picture.takeHome.status === "known"
              ? takeHomeLeavesOut(picture.takeHome).join(" ") || null
              : (picture.takeHome.notice ?? null)
          }
          housingPayment={picture.housingPayment}
          accounts={snapshot}
          onAddEntry={addOwnEntry}
          onDeleteEntry={async (id) => {
            await deleteEntry(id);
          }}
          onCancel={() => setView("budget")}
          onComplete={() => void handleWizardComplete()}
          onUpdateEntry={updateEntry}
        />
      ) : (
        <>
          {view === "editing" && Editor ? (
            <>
              {/* Removing or zeroing every entry keeps the editor open until Finish editing. */}
              {!isBudgetEmpty && <BudgetOverview entries={entries} picture={picture} />}
              <BudgetLinkNotice
                offers={picture.budgetLinkOffers}
                onAdd={addLinkedEntry}
                onChooseEntry={choosingEntry ? undefined : chooseEntry}
              />
              <Editor
                categories={allCategories}
                partnerMode={Boolean(userProfile?.partnerMode)}
                entries={entries}
                onAdd={addOwnEntry}
                onAddCategory={openAddCategory}
                onDelete={deleteEntry}
                onDeleteCategory={(category) => void handleDeleteCategory(category)}
                onUpdate={updateEntry}
                removableCategories={customCategories}
                linkedEntries={linkedEntries}
                linkableAccounts={linkableAccounts}
                accountLinkOffers={picture.budgetAccountLinkOffers}
                shadowedIds={picture.shadowedBudgetRowIds}
                linkOffers={choosingEntry ? picture.budgetLinkOffers : []}
                housingStatus={housingStatus}
                onSaveHousing={handleSaveHousing}
                onFinishEditing={finishEditing}
                addRequest={addRequest}
                canSetBills={canSetBills}
                canSetDates={canSetDates}
                month={month}
              />
            </>
          ) : isBudgetEmpty ? (
            <EmptyState
              action={
                <Button
                  data-testid="add-suggested-defaults-btn"
                  id="add-suggested-defaults-btn"
                  variant="primary"
                  // The same flow as the filled page's button of the same name: the wizard, in
                  // setup mode for an empty budget.
                  onClick={openWizard}
                >
                  {EMPTY.action}
                </Button>
              }
              description={EMPTY.description}
              title={EMPTY.title}
            />
          ) : (
            <>
              <BudgetOverview entries={entries} picture={picture} />
              <BudgetLinkNotice
                offers={picture.budgetLinkOffers}
                onAdd={addLinkedEntry}
                onChooseEntry={chooseEntry}
              />
            </>
          )}

          {view === "budget" && !isBudgetEmpty && (
            <BudgetCategoryList
              categories={allCategories}
              entries={pageEntries}
              goingOut={goingOut}
              hrefFor={(cat) =>
                // A mortgage holder's housing row opens the mortgage page, where its details live.
                cat === "housing" && housingStatus === "mortgage"
                  ? { to: "/app/mortgage", page: MORTGAGE_PAGE }
                  : undefined
              }
              metaFor={(cat) => (cat === "housing" ? housingTenureLabel(housingStatus) : undefined)}
              noticeFor={renderAccountLinkNotices}
              openCategory={openCategory}
              renderEntries={renderEntries}
              onEditBudget={openEditor}
              pageActions={addCommonItemsAction}
              onToggleCategory={(cat) => setOpenCategory((prev) => (prev === cat ? null : cat))}
            />
          )}

          {view === "budget" && entries.some((entry) => entry.paymentDay) ? (
            <Suspense fallback={null}>
              <BudgetPayments month={month} rows={picture.budgetRowsEveryMonth} />
            </Suspense>
          ) : null}

          {view === "budget" && showsBills ? (
            <Suspense fallback={null}>
              <YearlyBills
                month={month}
                rows={picture.budgetRowsEveryMonth}
                onAddMonths={canSetBills ? addMonths : undefined}
              />
            </Suspense>
          ) : null}

          {view === "budget" && !isBudgetEmpty && (
            <DatedBudgetLines changes={changesAhead} month={month} {...outsideMonth} />
          )}

          {/* Breathing room and its what-if, one section closed to a summary by default
              (collapsible sections spec, choice C). The zone only illustrates changes. */}
          {view === "budget" && !isBudgetEmpty && (
            <BreathingRoom
              action={
                breathingRoomChoices ? (
                  <BreathingRoomChoicesDialog
                    accountDetails={normalizedAccountDetails}
                    accounts={accountsWithBalances}
                    choices={breathingRoomChoices}
                    entries={pageEntries}
                    essentialSaverFor={essentialSaverFor}
                    lateForm={lateChoicesForm}
                    onOpenFailed={showOpenFailed}
                    onSaveChoices={(update) => updateProfile(update)}
                  />
                ) : null
              }
              figure={picture.monthsOfCover}
              target={targetPart("section")}
              targetSummary={targetPart("summary")}
              whatIf={
                <RunwayCalculator
                  accountDetails={normalizedAccountDetails}
                  accounts={accountsWithBalances}
                  baseline={picture.monthsOfCover}
                  collapsible
                  entries={pageEntries}
                  headingAs="h3"
                  scenario={runwayScenario}
                  onScenarioChange={handleScenarioChange}
                />
              }
            />
          )}

          {/* The same note for every UK user, never triggered by their figures (advice policy R3, R4). */}
          {showLivingCostsHelp ? (
            <Suspense fallback={null}>
              <LivingCostsHelp />
            </Suspense>
          ) : null}

          {/* The same line for every user, never triggered by their figures (ruling 1, R3, R4).
              MoneyHelper is the UK's service, so it is left out elsewhere. */}
          {ukRules ? <DebtHelpLink /> : null}
        </>
      )}

      {childcareMonthly === null || ChildcareForm === null ? null : (
        <ChildcareForm
          entries={entries}
          monthly={childcareMonthly}
          onAdd={addOwnEntry}
          onClose={() => setChildcareMonthly(null)}
          onSaved={(category) => {
            setChildcareMonthly(null);
            setOpenCategory(category);
            toastApi?.toast({ title: EDITOR.saved });
            focusCategoryRow(category);
          }}
          onUpdate={updateEntry}
        />
      )}

      {planUse ? (
        <planUse.Form
          canSetDates={canSetDates}
          canSetBills={canSetBills}
          entries={entries}
          request={planUse.request}
          onAdd={addOwnEntry}
          onClose={() => {
            setActionError(null);
            planUse.close();
          }}
          onSaved={(category, words) => {
            planUse.close();
            setOpenCategory(category);
            toastApi?.toast({ title: words });
            focusCategoryRow(category);
          }}
          onUpdate={updateEntry}
        />
      ) : null}

      {CategoryForm ? (
        <CategoryForm
          open={isAddCategoryOpen}
          onClose={() => setIsAddCategoryOpen(false)}
          onAddCategory={handleAddCategory}
          existingCategories={allCategories}
        />
      ) : null}
    </PageBody>
  );
};

export default BudgetContainer;

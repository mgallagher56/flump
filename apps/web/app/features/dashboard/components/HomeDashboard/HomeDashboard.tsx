import {
  getUkTaxYearContext,
  netWorthBasisFromProfile,
  selectHomeStrip,
} from "@flump/finance-engine";
import type {
  FigureWorking,
  HomeStripBudget,
  NetWorthChoicesAvailable,
  NetWorthLeftOut,
  NetWorthTrend,
} from "@flump/finance-engine";
import { SlidersHorizontal } from "@flump/icons/web";
import {
  Button,
  formatMoney,
  HeroFigure,
  Icon,
  PageBody,
  PageHeader,
  ProjectionNotice,
  TaxRatesStatusBanner,
  VisuallyHidden,
} from "@repo/ui";
import { useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { HOME_VALUE_MISSING_TEXT } from "~/features/accounts/components/NetWorthBasisLine/NetWorthBasisLine";
import { HouseholdDashboardView } from "~/features/household/components/HouseholdDashboardView/HouseholdDashboardView";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import type { HouseholdPageViewData, HouseholdViewMode } from "~/features/household/household";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { HISTORY_ROUTE, isCheckInDue } from "~/features/snapshot/checkInDue";
import type { CheckInDueInput } from "~/features/snapshot/checkInDue";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { normalizeProfile, useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import type { DebtSummary } from "~/utils/debtSummary";
import {
  ALL_DASHBOARD_WIDGET_KEYS,
  DEFAULT_DASHBOARD_WIDGETS,
  DEFAULT_ENABLED_PAGES,
  isDashboardWidgetKey,
} from "~/utils/pageConfig";
import type { AppPageKey, DashboardWidgetKey } from "~/utils/pageConfig";
import { isFeatureOn, shownPages } from "~/utils/rollout";
import { netWorthDelta } from "../../netWorthDelta";
import type { PriorNetWorth } from "../../netWorthDelta";
import {
  isDefaultSectionOrder,
  orderSections,
  resolveSectionOrder,
  SECTION_PRIORITY,
  selectSectionCards,
} from "../../sectionOrder";
import { BudgetWidget } from "../BudgetWidget/BudgetWidget";
import { CheckInRow } from "../CheckInRow/CheckInRow";
import { DashboardEmptyState } from "../DashboardEmptyState/DashboardEmptyState";
import { DashboardKpiStrip, stripShowsDebt } from "../DashboardKpiStrip/DashboardKpiStrip";
import { DebtWidget, debtCardShowsEstimate } from "../DebtWidget/DebtWidget";
import { MortgageWidget } from "../MortgageWidget/MortgageWidget";
import { NetWorthEditButton, netWorthEditOffered } from "../NetWorthEditButton/NetWorthEditButton";
import { NetWorthTrendBars } from "../NetWorthTrendBars/NetWorthTrendBars";
import { PensionWidget } from "../PensionWidget/PensionWidget";
import { SavingsWidget } from "../SavingsWidget/SavingsWidget";
import { SetupChecklist } from "../SetupChecklist/SetupChecklist";
import type { SetupChecklistProps } from "../SetupChecklist/SetupChecklist";
import { TaxWidget, taxCardShowsEstimate } from "../TaxWidget/TaxWidget";
import { WidgetVisibilityPanel } from "../WidgetVisibilityPanel/WidgetVisibilityPanel";
import {
  dashboardHeader,
  housekeepingGroup,
  sectionsFoot,
  sectionsRegion,
  showHideButton,
  widgetGrid,
} from "./HomeDashboard.styles";

export interface HomeDashboardProps {
  user?: unknown;
  checklistProps: SetupChecklistProps;
  /** E30 monthly check-in. */
  checkIn?: CheckInDueInput | null;
  /** The latest recorded month before this one, for the hero's one delta. */
  netWorthPrior?: PriorNetWorth | null;
  /**
   * The hero's trend bars from `selectNetWorthTrend` (the last seven recorded months, plus today's
   * bar when this month has no check-in). Null with no recorded months: no bars are drawn.
   */
  netWorthTrend?: NetWorthTrend | null;
  userProfile?: Partial<UserProfile> | UserProfile;
  accountsData: any;
  budgetData: any;
  savingsData: any;
  pensionData: any;
  mortgageData: any;
  forecastData?: unknown;
  taxData: any;
  debtData?: DebtSummary | null;
  /**
   * Home's "What you owe": the picture's `consumerDebtTotal` (cards, loans, overdrafts and
   * overdrawn current accounts, with or without a debt account; `fable-decider`, 27 November
   * 2026). The Debt section card still reads `debtData`.
   */
  consumerDebtTotal?: number | null;
  /** Engine-built working for consumer debt total in the strip (W5 / G15). */
  consumerDebtWorking?: FigureWorking | null;
  /** Which net worth choices apply to these accounts (Settings' rule), for the hero's pencil (H6). */
  netWorthChoices?: NetWorthChoicesAvailable | null;
  /**
   * Whether "Choose what shows here" choices (which sections show and their order) are saved to
   * the user's profile. `false` keeps them in this session only and never calls the backend
   * (stories).
   */
  persistVisibility?: boolean;
  /**
   * Household view for the Me / Household switch (E34 C4). Null or omitted hides the switch.
   */
  householdView?: HouseholdPageViewData | null;
}

/** True for an engine-built working: a sum or a formula (G15). */
const isFigureWorking = (value: unknown): value is FigureWorking =>
  typeof value === "object" &&
  value !== null &&
  "kind" in value &&
  (value.kind === "sum" || value.kind === "formula");

/**
 * The engine's working that the loader put on a section's data, or null when there is none. The
 * working is built with its figure in the engine (Law 16); Home only passes it on.
 */
const workingOf = (data: unknown, key: string): FigureWorking | null => {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const value: unknown = Object.entries(data).find(([name]) => name === key)?.[1];
  return isFigureWorking(value) ? value : null;
};

export const HERO_LABEL = "Net worth";
/** The hero label when net worth includes the home at the user's own estimate (D3). */
export const HERO_LABEL_WITH_HOME = "Net worth, including your home estimate";

/** The dashboard's one control for which sections show. */
export const SHOW_HIDE_LABEL = "Choose what shows here";

export { SECTION_PRIORITY, selectSectionCards };

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** The hero value with its `data-figure` hook; a minus is spoken as "minus". */
const heroValue = (netWorth: number) => {
  const formatted = formatMoney(netWorth, { fractionDigits: 0 });
  return (
    <span data-figure="netWorth">
      {formatted.spoken ? (
        <>
          <span aria-hidden="true">{formatted.text}</span>
          <VisuallyHidden>{formatted.spoken}</VisuallyHidden>
        </>
      ) : (
        formatted.text
      )}
    </span>
  );
};

/**
 * The dashboard (E16 PR 4, R2-4): h1, the net worth hero with at most one delta, a strip of two
 * supporting figures (number budget N1 4), the setup and check-in rows when they apply, then a card
 * for each ticked section with something to show (no four-card cap since the owner decision of
 * 17 Nov 2026), with one notice at their foot when a card shows an estimate. Every figure is a saved fact or
 * labelled as an estimate, and none repeats.
 */
/** The net worth hero's prompt before any account is saved (the phone app says the same). */
export const HERO_EMPTY_PROMPT = "Add an account to see your net worth.";
/** The same while Accounts is not open to this person yet (rollout flags): no way in to offer. */
export const HERO_EMPTY_PROMPT_ACCOUNTS_CLOSED =
  "Your net worth shows here once accounts open in Flump.";

export const HomeDashboard: FC<HomeDashboardProps> = ({
  checklistProps,
  checkIn = null,
  netWorthPrior = null,
  netWorthTrend = null,
  userProfile,
  accountsData,
  budgetData,
  savingsData,
  pensionData,
  mortgageData,
  taxData,
  debtData,
  consumerDebtTotal = null,
  consumerDebtWorking = null,
  netWorthChoices = null,
  persistVisibility = true,
  householdView = null,
}) => {
  const [viewMode, setViewMode] = useState<HouseholdViewMode>("me");
  const {
    profile: hookProfile,
    updateProfile,
    markChecklistStep,
    dismissChecklist,
  } = useUserProfile();
  const profile = useMemo(
    () => (userProfile ? normalizeProfile(userProfile) : hookProfile),
    [userProfile, hookProfile],
  );

  const [panelOpen, setPanelOpen] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  // Optimistic copy of dashboardWidgets while a change is saving, or the whole truth when not saved.
  const [visibilityOverride, setVisibilityOverride] = useState<Array<DashboardWidgetKey> | null>(
    null,
  );
  // The same for dashboardWidgetOrder.
  const [orderOverride, setOrderOverride] = useState<Array<DashboardWidgetKey> | null>(null);
  const [skippedChecklistSteps, setSkippedChecklistSteps] = useState<Array<string>>([]);
  const [checklistError, setChecklistError] = useState<string | null>(null);

  // An empty budget means what is left over and breathing room are unknown, not zero. The
  // loader's picture decides; data without the field (stories and tests) falls back to its totals.
  const budgetKnown =
    typeof budgetData?.budgetKnown === "boolean"
      ? budgetData.budgetKnown
      : (budgetData?.monthlyIncome ?? 0) > 0 || (budgetData?.monthlyExpenses ?? 0) > 0;

  // The strip's cards come from the engine's one rule (E12 S5b), which the mobile app shares: left
  // over, short or income only, then what is owed or the pension pots. Data without the loader's
  // flags (stories and tests) falls back to its totals.
  const budgetIncome = finiteOrNull(budgetData?.monthlyIncome);
  const stripBudget: HomeStripBudget = budgetKnown
    ? {
        status: "known",
        income: budgetIncome,
        surplus: finiteOrNull(budgetData?.monthlySurplus),
        hasIncome:
          typeof budgetData?.hasIncome === "boolean"
            ? budgetData.hasIncome
            : (budgetIncome ?? 0) > 0,
        hasSpending:
          typeof budgetData?.hasSpending === "boolean"
            ? budgetData.hasSpending
            : (budgetData?.monthlyExpenses ?? 0) > 0 || (budgetData?.budgetedSavings ?? 0) > 0,
        leavesOut: budgetData?.budgetLeavesOut ?? null,
        surplusWorking: workingOf(budgetData, "surplusWorking"),
        shortfallWorking: workingOf(budgetData, "shortfallWorking"),
        incomeWorking: workingOf(budgetData, "incomeWorking"),
      }
    : typeof budgetData?.budgetNotice === "string"
      ? { status: "refused", notice: budgetData.budgetNotice }
      : { status: "unknown" };

  const features = useRolloutFeatures();
  // Enabled pages according to UserProfile, in the fixed canonical order, less any whose area is
  // not open yet (rollout flags): the choice itself is kept for when it opens.
  const enabledPages = useMemo<Array<AppPageKey>>(
    () =>
      shownPages((profile.enabledPages as Array<AppPageKey>) || DEFAULT_ENABLED_PAGES, features),
    [profile.enabledPages, features],
  );
  // The user's section order, kept in the profile beside which sections show. Sections the saved
  // order does not name (new ones) go at the end; nothing saved is the default order.
  const sectionOrder = useMemo<Array<DashboardWidgetKey>>(
    () =>
      resolveSectionOrder(orderOverride ?? (profile.dashboardWidgetOrder as Array<string> | null)),
    [orderOverride, profile.dashboardWidgetOrder],
  );
  // The panel lists sections in the same order the cards are drawn (one shared order).
  const applicableKeys = useMemo<Array<DashboardWidgetKey>>(
    () =>
      orderSections(
        ALL_DASHBOARD_WIDGET_KEYS.filter((k) => enabledPages.includes(k)),
        sectionOrder,
      ),
    [enabledPages, sectionOrder],
  );

  // Every section the user has chosen to show, including ones for pages that are switched off, so
  // a toggle never drops them from the saved list. A saved "accounts" (a card no longer drawn) is
  // read past, and left out of the next save.
  const savedWidgets = useMemo<Array<DashboardWidgetKey>>(
    () =>
      visibilityOverride ??
      (profile.dashboardWidgets
        ? (profile.dashboardWidgets as Array<string>).filter(isDashboardWidgetKey)
        : DEFAULT_DASHBOARD_WIDGETS),
    [visibilityOverride, profile.dashboardWidgets],
  );
  // The chosen sections whose page is switched on: the ones shown.
  const dashboardWidgets = useMemo<Array<DashboardWidgetKey>>(
    () => savedWidgets.filter((k) => enabledPages.includes(k as AppPageKey)),
    [savedWidgets, enabledPages],
  );

  // Last list the backend confirmed (or, when not persisting, the last local choice). Used as the
  // revert target so a failed save never resurrects state from before an earlier successful one.
  const confirmedRef = useRef<Array<DashboardWidgetKey> | null>(null);
  const saveSeqRef = useRef(0);

  const handleToggleWidget = async (key: DashboardWidgetKey) => {
    const shown = new Set(savedWidgets);
    if (shown.has(key)) {
      shown.delete(key);
    } else {
      shown.add(key);
    }
    // Canonical order; entries for switched-off pages are kept, not dropped.
    const next = ALL_DASHBOARD_WIDGET_KEYS.filter((k) => shown.has(k));
    const seq = ++saveSeqRef.current;

    setVisibilityError(null);
    setVisibilityOverride(next);
    if (!persistVisibility) {
      confirmedRef.current = next;
      return;
    }
    try {
      // Only dashboardWidgets is written: order, sizes and per-section config are left alone.
      await updateProfile({ dashboardWidgets: next });
      confirmedRef.current = next;
      // A newer toggle owns the override now; otherwise the saved profile is the truth again.
      if (seq === saveSeqRef.current && !userProfile) {
        setVisibilityOverride(null);
      }
    } catch {
      if (seq !== saveSeqRef.current) {
        return;
      }
      setVisibilityOverride(confirmedRef.current);
      setVisibilityError("We could not save that change. Your dashboard is unchanged. Try again.");
    }
  };

  const confirmedOrderRef = useRef<Array<DashboardWidgetKey> | null>(null);
  const orderSeqRef = useRef(0);

  /**
   * Saves a new order. Only dashboardWidgetOrder is written, as the full order (hidden sections
   * keep their place), or `[]` for the default order. Optimistic, reverted on failure.
   */
  const saveOrder = async (next: Array<DashboardWidgetKey>) => {
    const saved = isDefaultSectionOrder(next) ? [] : next;
    const seq = ++orderSeqRef.current;
    if (confirmedOrderRef.current === null) {
      confirmedOrderRef.current = sectionOrder;
    }
    setVisibilityError(null);
    setOrderOverride(saved);
    if (!persistVisibility) {
      confirmedOrderRef.current = saved;
      return;
    }
    try {
      await updateProfile({ dashboardWidgetOrder: saved });
      confirmedOrderRef.current = saved;
      if (seq === orderSeqRef.current && !userProfile) {
        setOrderOverride(null);
      }
    } catch {
      if (seq !== orderSeqRef.current) {
        return;
      }
      setOrderOverride(confirmedOrderRef.current);
      setVisibilityError("We could not save that change. Your dashboard is unchanged. Try again.");
    }
  };

  // Moves are made in the full order, so a section hidden or switched off keeps its place.
  const handleMoveSection = (key: DashboardWidgetKey, offset: -1 | 1) => {
    const neighbourIndex = applicableKeys.indexOf(key) + offset;
    const neighbour = applicableKeys[neighbourIndex];
    if (!neighbour) {
      return;
    }
    // Swap with the neighbour the panel shows, even if a switched-off page sits between them.
    const next = [...sectionOrder];
    const a = next.indexOf(key);
    const b = next.indexOf(neighbour);
    next[a] = neighbour;
    next[b] = key;
    void saveOrder(next);
  };

  const handleResetOrder = () => void saveOrder([...SECTION_PRIORITY]);

  const effectiveCompletedSteps = useMemo(
    () => Array.from(new Set([...checklistProps.completedSteps, ...skippedChecklistSteps])),
    [checklistProps.completedSteps, skippedChecklistSteps],
  );

  const handleSkipChecklistStep = async (stepKey: string) => {
    setChecklistError(null);
    setSkippedChecklistSteps((prev) => (prev.includes(stepKey) ? prev : [...prev, stepKey]));
    if (!persistVisibility || !markChecklistStep) {
      return;
    }
    try {
      await markChecklistStep(stepKey, true);
    } catch {
      setSkippedChecklistSteps((prev) => prev.filter((k) => k !== stepKey));
      setChecklistError("We could not save that step change. Try again.");
    }
  };

  const hasAccounts = Boolean(checklistProps.hasAccounts || (accountsData?.accountsCount ?? 0) > 0);
  // The links under the figure lead only to areas open to this person (rollout flags).
  const accountsListOn = isFeatureOn(features, "accountsList");
  const historyOn = isFeatureOn(features, "netWorthHistory");
  // The check-in row, when due, is Home's one notice: the setup-finished row then stays away (P27).
  const checkInShows = Boolean(
    checkIn && hasAccounts && isCheckInDue(checkIn) && isFeatureOn(features, "checkIn"),
  );

  const hasData = (key: DashboardWidgetKey): boolean => {
    switch (key) {
      case "budget":
        return Boolean(checklistProps.hasBudget || budgetKnown);
      case "savings":
        return Boolean((savingsData?.accountsCount ?? 0) > 0 || checklistProps.hasSavings);
      case "pension":
        return Boolean((pensionData?.potsCount ?? 0) > 0 || checklistProps.hasPension);
      case "mortgage":
        return Boolean(
          (mortgageData?.hasMortgageAccount && mortgageData?.mortgageBalance) ||
          checklistProps.hasMortgageAccount,
        );
      case "tax":
        return Boolean(checklistProps.hasTax || (taxData?.recordsCount ?? 0) > 0);
      case "debt":
        return (debtData?.totalDebt ?? 0) > 0;
      default:
        return false;
    }
  };

  const cards = selectSectionCards(dashboardWidgets.filter(hasData), sectionOrder);
  const anyShown = dashboardWidgets.length > 0;

  // Figures: unknown stays null (rendered "Not set"); only a real zero is £0.
  const netWorth = hasAccounts ? finiteOrNull(accountsData?.netWorth) : null;
  const netWorthWorking = workingOf(accountsData, "netWorthWorking");
  const homeEstimate = hasAccounts ? finiteOrNull(accountsData?.homeEstimate) : null;
  const strip = selectHomeStrip({
    budget: stripBudget,
    consumerDebt: finiteOrNull(consumerDebtTotal),
    consumerDebtWorking: consumerDebtWorking ?? null,
    pensionPot:
      (pensionData?.potsCount ?? 0) > 0 ? finiteOrNull(pensionData?.totalPensionBalance) : null,
    pensionPotWorking: workingOf(pensionData, "potsWorking"),
  });
  const totalOwed = strip.second.kind === "owed" ? strip.second.figure : null;
  const currentMonth = checkIn?.currentMonth ?? londonMonth();
  const delta = netWorthDelta(netWorth, netWorthPrior, currentMonth);
  // D3: when net worth counts the user's own home estimate, the hero label says so in every case,
  // so the label survives alongside the delta (the hero has room for a delta or a sub-line only).
  // Net worth choices: what the figure leaves out. The home estimate is in the label only while
  // property counts.
  const leftOut: Array<NetWorthLeftOut> =
    hasAccounts && Array.isArray(accountsData?.leftOut) ? accountsData.leftOut : [];
  const homeCounted = homeEstimate !== null && homeEstimate > 0 && !leftOut.includes("property");
  const heroLabel = homeCounted ? HERO_LABEL_WITH_HOME : HERO_LABEL;
  // Beside the figure on a wide hero, under it on a phone; dropped when net worth is unknown.
  const trendAside = netWorthTrend ? <NetWorthTrendBars trend={netWorthTrend} /> : undefined;

  // The tax card's "Unverified estimate" sentence opens from its own badge (H3); the page's one
  // projection notice stays at the foot of the cards while a card shows an estimate.
  const showsTaxEstimate = cards.includes("tax") && taxCardShowsEstimate(taxData);
  const showsDebtEstimate = cards.includes("debt") && debtCardShowsEstimate(debtData);
  const showNotice = showsTaxEstimate || showsDebtEstimate;
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);

  // What the figure leaves out is said in its info pop-up (H6): the engine's working carries the
  // choices it leaves out, and Home adds a home with no value yet.
  const homeValueMissing = leftOut.includes("homeValueMissing");
  const heroWorking: FigureWorking | undefined =
    netWorth === null || !netWorthWorking
      ? undefined
      : homeValueMissing && netWorthWorking.kind === "sum"
        ? { ...netWorthWorking, notes: [...(netWorthWorking.notes ?? []), HOME_VALUE_MISSING_TEXT] }
        : netWorthWorking;
  // The pencil opens the same choices as Settings, saved in place (H6).
  const editChoices = hasAccounts ? netWorthChoices : null;
  const basis = netWorthBasisFromProfile(profile);
  const editButton =
    netWorth !== null && netWorthEditOffered(editChoices) ? (
      <NetWorthEditButton
        choices={editChoices}
        countPension={basis.countPension}
        countProperty={basis.countProperty}
        countStudentLoan={basis.countStudentLoan}
        homeValueMissing={homeValueMissing}
        onSave={(update) => updateProfile(update)}
      />
    ) : undefined;
  // The whole card opens the net worth history, which has the chart and the table (H5).
  const historyLink = historyOn ? (
    <Link
      data-testid="home-net-worth-history-link"
      id="home-net-worth-history-link"
      to={HISTORY_ROUTE}
    >
      <VisuallyHidden>Net worth history</VisuallyHidden>
    </Link>
  ) : undefined;

  return (
    <PageBody data-testid="dashboard-page" id="dashboard-page">
      <PageHeader
        titleAside={<PageHelp page="home" />}
        className={dashboardHeader()}
        // The page icon, empty or filled in; the empty state has none, so one is in view.
        illustration="empty-goals"
        title="Your money"
      />

      {householdView ? <HouseholdViewSwitch value={viewMode} onChange={setViewMode} /> : null}

      {householdView && viewMode === "household" ? (
        <HouseholdDashboardView data={householdView} />
      ) : (
        <>
          {/* The monthly check-in, when due, first under the page header (H2). */}
          {checkInShows && checkIn ? <CheckInRow {...checkIn} /> : null}

          <TaxRatesStatusBanner {...ratesContext} />

          <div className={housekeepingGroup()}>
            <SetupChecklist
              {...checklistProps}
              anotherNoticeShows={checkInShows}
              completedSteps={effectiveCompletedSteps}
              enabledPages={enabledPages}
              // Saved on the profile (decision 13).
              dismissed={Boolean(checklistProps.dismissed || profile.setupChecklistDismissed)}
              onDismiss={persistVisibility ? dismissChecklist : undefined}
              onSkipStep={handleSkipChecklistStep}
              skipError={checklistError}
            />
          </div>

          {/* The net worth card heads the sections, full width, with the section cards straight
              after it in two columns at every width (Marc, 20 Dec 2026, H2). The heading is for
              assistive technology only. */}
          <section
            aria-labelledby="dashboard-sections-title"
            className={sectionsRegion()}
            data-testid="dashboard-sections"
            id="dashboard-sections"
          >
            <VisuallyHidden as="h2" id="dashboard-sections-title">
              Your sections
            </VisuallyHidden>
            {delta ? (
              <HeroFigure
                aside={trendAside}
                cardLink={historyLink}
                cornerActions={editButton}
                delta={delta}
                label={heroLabel}
                value={netWorth === null ? null : heroValue(netWorth)}
                working={heroWorking}
                workingId="home-net-worth-working"
              />
            ) : (
              <HeroFigure
                aside={trendAside}
                cardLink={historyLink}
                cornerActions={editButton}
                emptyAction={
                  // No way in while Accounts is not open yet (rollout flags).
                  accountsListOn ? (
                    <Button asChild size="sm" variant="ghost">
                      <Link to="/app/accounts">Add an account</Link>
                    </Button>
                  ) : undefined
                }
                emptyPrompt={accountsListOn ? HERO_EMPTY_PROMPT : HERO_EMPTY_PROMPT_ACCOUNTS_CLOSED}
                label={heroLabel}
                value={netWorth === null ? null : heroValue(netWorth)}
                working={heroWorking}
                workingId="home-net-worth-working"
              />
            )}

            {cards.length === 0 ? (
              <DashboardEmptyState
                accountsOpen={accountsListOn}
                reason={anyShown ? "setup" : "hidden"}
                onChooseWidgets={() => setPanelOpen(true)}
              />
            ) : (
              <div className={widgetGrid({ odd: cards.length % 2 === 1 })}>
                {cards.map((key) => {
                  switch (key) {
                    case "budget":
                      return <BudgetWidget data={budgetData} key="budget" />;
                    case "debt":
                      return <DebtWidget data={debtData} key="debt" />;
                    case "savings":
                      return <SavingsWidget data={savingsData} key="savings" />;
                    case "pension":
                      return (
                        <PensionWidget
                          data={pensionData}
                          key="pension"
                          potInStrip={!stripShowsDebt(totalOwed)}
                        />
                      );
                    case "mortgage":
                      return <MortgageWidget data={mortgageData} key="mortgage" />;
                    case "tax":
                      return <TaxWidget data={taxData} key="tax" />;
                    default:
                      return null;
                  }
                })}
              </div>
            )}

            <div className={sectionsFoot()}>
              {/* A small control at the end of the cards it changes (owner, 19 Nov 2026). */}
              <Button
                aria-haspopup="dialog"
                className={showHideButton()}
                id="dashboard-show-hide"
                size="sm"
                variant="ghost"
                onClick={() => setPanelOpen(true)}
              >
                <Icon icon={SlidersHorizontal} size="sm" stamp="small" />
                {SHOW_HIDE_LABEL}
              </Button>
            </div>
          </section>

          {/* Left over and what you owe, after the section cards (H2; the owner is asked whether
              to keep it). A refused budget is not set here: the strip shows its prompt and the
              Budget card says why. */}
          <DashboardKpiStrip
            firstWorking={"working" in strip.first ? (strip.first.working ?? null) : null}
            incomeOnly={strip.first.kind === "incomeOnly" ? strip.first.figure : null}
            leavesOut={"leavesOut" in strip.first ? strip.first.leavesOut : null}
            monthlySurplus={
              strip.first.kind === "leftOver" || strip.first.kind === "short"
                ? strip.first.figure
                : null
            }
            short={strip.first.kind === "short"}
            pensionPot={strip.second.kind === "pension" ? strip.second.figure : null}
            secondWorking={"working" in strip.second ? (strip.second.working ?? null) : null}
            totalOwed={totalOwed}
          />

          {/* The page's one projection notice, for the estimates above, at the foot of the page. */}
          {showNotice ? <ProjectionNotice /> : null}

          <WidgetVisibilityPanel
            error={visibilityError}
            // Back to the cards' button when the sheet opened with nothing focused (P10).
            returnFocusTo={() => document.getElementById("dashboard-show-hide")}
            open={panelOpen}
            shownKeys={cards}
            visibleKeys={dashboardWidgets}
            widgetKeys={applicableKeys}
            onOpenChange={setPanelOpen}
            onMove={handleMoveSection}
            onResetOrder={handleResetOrder}
            orderIsDefault={isDefaultSectionOrder(sectionOrder)}
            onToggle={(key) => void handleToggleWidget(key)}
          />
        </>
      )}
    </PageBody>
  );
};

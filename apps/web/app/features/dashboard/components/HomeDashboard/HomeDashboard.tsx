import { DEFAULT_ENABLED_PAGES, HOME_SECTION_ORDER, usesUkRules } from "@flump/api-contract";
import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { CHECKLIST, HOME } from "@flump/copy/home";
import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { getUkTaxYearContext, netWorthBasisFromProfile } from "@flump/finance-engine";
import type {
  FigureWorking,
  NetWorthChoicesAvailable,
  NetWorthLeftOut,
  NetWorthTrend,
} from "@flump/finance-engine";
import { SlidersHorizontal } from "@flump/icons/web";
import {
  Button,
  HeroFigure,
  Icon,
  PageBody,
  PageHeader,
  TaxRatesStatusBanner,
  VisuallyHidden,
  InlineAlert,
} from "@repo/ui";
import { lazy, Suspense, useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { NetWorthTrendBars } from "~/components/charts/NetWorthTrendBars/NetWorthTrendBars";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { HOME_VALUE_MISSING_TEXT } from "~/features/accounts/components/NetWorthBasisLine/NetWorthBasisLine";
import { WaitingAppRow } from "~/features/ai-connections/components/WaitingAppRow/WaitingAppRow";
import type { McpConnectedApp } from "~/features/ai-connections/mcpConnectedApp";
import { useMcpConnections } from "~/features/ai-connections/useMcpConnections";
import type { HomeChartsPlan } from "~/features/home-charts/homeCharts.server";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import { HouseholdViewWait } from "~/features/household/components/HouseholdViewWait/HouseholdViewWait";
import { useHouseholdView } from "~/features/household/hooks/useHouseholdView";
import type { HouseholdPageViewData } from "~/features/household/household";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { HISTORY_ROUTE, isCheckInDue } from "~/features/snapshot/checkInDue";
import type { CheckInDueInput } from "~/features/snapshot/checkInDue";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { useLateComponent } from "~/hooks/useLateComponent";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { normalizeProfile, useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import type { DebtSummary } from "~/utils/debtSummary";
import type { AppPageKey, DashboardWidgetKey } from "~/utils/pageConfig";
import { isFeatureOn, shownPages } from "~/utils/rollout";
import type { HomeBoardParts } from "../../homeBoardParts";
import type { HomeCardLineViews } from "../../homeCardLines";
import type { HomeExtraCardView } from "../../homeExtraCards";
import { netWorthDelta } from "../../netWorthDelta";
import type { PriorNetWorth } from "../../netWorthDelta";
import { sectionFigure } from "../../sectionFigure";
import type { ListedFigure } from "../../sectionFigure";
import { BudgetWidget } from "../BudgetWidget/BudgetWidget";
import { CheckInRow } from "../CheckInRow/CheckInRow";
import { DebtWidget, debtCardShowsEstimate } from "../DebtWidget/DebtWidget";
import { FinishSetupRow } from "../FinishSetupRow/FinishSetupRow";
import { CHANGE_PAGE_ID, HomeBoard } from "../HomeBoard/HomeBoard";
import { MortgageWidget } from "../MortgageWidget/MortgageWidget";
import { NetWorthEditButton, netWorthEditOffered } from "../NetWorthEditButton/NetWorthEditButton";
import { PensionWidget } from "../PensionWidget/PensionWidget";
import { SavingsWidget } from "../SavingsWidget/SavingsWidget";
import { SetupChecklist } from "../SetupChecklist/SetupChecklist";
import type { SetupChecklistProps } from "../SetupChecklist/SetupChecklist";
import { TaxWidget, taxCardShowsEstimate } from "../TaxWidget/TaxWidget";
import { WaitingImportsRow } from "../WaitingImportsRow/WaitingImportsRow";
import { dashboardHeader, dashboardPage, housekeepingGroup } from "./HomeDashboard.styles";

export interface HomeDashboardProps {
  user?: unknown;
  checklistProps: SetupChecklistProps;
  /** Set-up is not finished: Home leads back to it, in place of the check-in and the checklist. */
  finishSetupAt?: string | null;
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
  cardLines?: HomeCardLineViews | null;
  /** Which net worth choices apply to these accounts (Settings' rule), for the hero's pencil (H6). */
  netWorthChoices?: NetWorthChoicesAvailable | null;
  /** Where the charts go, or null while they are not open to this person. */
  charts?: HomeChartsPlan | null;
  /** The cards the person added beside their sections. */
  extraCards?: ReadonlyArray<HomeExtraCardView> | undefined;
  /**
   * Whether changes to the page are saved to the user's profile. `false` keeps them in this
   * session only and never calls the backend (stories).
   */
  persistVisibility?: boolean;
  /**
   * Household view for the Me / Household switch (E34 C4). Null or omitted hides the switch.
   */
  householdView?: HouseholdPageViewData | null;
  appsWaiting?: Array<McpConnectedApp> | null;
  canOfferFigures?: boolean;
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

const HERO_LABEL = HOME.heroLabel;
/** The hero label when net worth includes the home at the user's own estimate (D3). */
const HERO_LABEL_WITH_HOME = HOME.heroLabelWithHome;

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/**
 * The dashboard (E16 PR 4, R2-4): h1, the net worth hero with at most one delta, the setup and
 * check-in rows when they apply, then a card
 * for each ticked section with something to show (no four-card cap since the owner decision of
 * 17 Nov 2026), with one notice at their foot when a card shows an estimate. Every figure is a saved fact or
 * labelled as an estimate, and none repeats.
 */
/** The net worth hero's prompt before any account is saved (the phone app says the same). */
const HERO_EMPTY_PROMPT = HOME.emptyPrompt;
/** The same while Accounts is not open to this person yet (rollout flags): no way in to offer. */
const HERO_EMPTY_PROMPT_ACCOUNTS_CLOSED = HOME.emptyPromptAccountsClosed;

const BringFiguresOffer = lazy(async () => ({
  default: (await import("../BringFiguresOffer/BringFiguresOffer")).BringFiguresOffer,
}));

const loadHouseholdView = () =>
  import("~/features/household/fetchHouseholdView").then((module) => module.fetchHouseholdView());

const loadBoardParts = () =>
  import("../../fetchHomeBoardParts").then((module) => module.fetchHomeBoardParts());

export const HomeDashboard: FC<HomeDashboardProps> = ({
  finishSetupAt = null,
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
  cardLines = null,
  netWorthChoices = null,
  charts = null,
  extraCards,
  persistVisibility = true,
  householdView = null,
  appsWaiting = [],
  canOfferFigures = false,
}) => {
  const household = useHouseholdView(loadHouseholdView);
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

  const [isArranging, setIsArranging] = useState(false);
  const [arrangeFailed, setArrangeFailed] = useState(false);
  const board = useLateComponent<HomeBoardParts>(() => null, loadBoardParts);
  const arrange = () => {
    setArrangeFailed(false);
    board.open(
      () => setIsArranging(true),
      () => setArrangeFailed(true),
    );
  };
  const [skippedChecklistSteps, setSkippedChecklistSteps] = useState<Array<string>>([]);
  const [checklistError, setChecklistError] = useState<string | null>(null);

  // An empty budget means what is left over and breathing room are unknown, not zero. The
  // loader's picture decides; data without the field (stories and tests) falls back to its totals.
  const budgetKnown =
    typeof budgetData?.budgetKnown === "boolean"
      ? budgetData.budgetKnown
      : (budgetData?.monthlyIncome ?? 0) > 0 || (budgetData?.monthlyExpenses ?? 0) > 0;

  const features = useRolloutFeatures();
  const connected = useMcpConnections({
    enabled: persistVisibility && isFeatureOn(features, "connectAi"),
    readOnOpen: appsWaiting === null,
    messages: CONNECTED_APPS,
  });
  const waitingApps =
    connected.apps && !connected.loadFailed
      ? connected.apps.filter((app) => app.status === "pending")
      : (appsWaiting ?? []);
  const ukRules = usesUkRules(profile?.country);
  // Enabled pages according to UserProfile, in the fixed canonical order, less any whose area is
  // not open yet (rollout flags): the choice itself is kept for when it opens.
  const enabledPages = useMemo<Array<AppPageKey>>(
    () =>
      shownPages((profile.enabledPages as Array<AppPageKey>) || DEFAULT_ENABLED_PAGES, features),
    [profile.enabledPages, features],
  );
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
      setChecklistError(CHECKLIST.skipError);
    }
  };

  const hasAccounts = Boolean(checklistProps.hasAccounts || (accountsData?.accountsCount ?? 0) > 0);
  // The links under the figure lead only to areas open to this person (rollout flags).
  const accountsListOn = isFeatureOn(features, "accountsList");
  const historyOn = isFeatureOn(features, "netWorthHistory");
  const waitingImports = useWaitingImports();
  // Home shows one notice (P27): an AI app waiting for approval, then an import waiting for review,
  // which is cleared after a week, then the check-in while it is due, then the finished setup.
  const checkInShows = Boolean(
    waitingApps.length === 0 &&
    waitingImports === 0 &&
    !finishSetupAt &&
    checkIn &&
    hasAccounts &&
    isCheckInDue(checkIn) &&
    isFeatureOn(features, "checkIn"),
  );

  const offersFigures =
    canOfferFigures &&
    !connected.apps?.some((app) => app.status === "approved") &&
    waitingApps.length === 0 &&
    waitingImports === 0 &&
    !checkInShows;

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

  // Figures: unknown stays null (rendered "Not set"); only a real zero is £0.
  const netWorth = hasAccounts ? finiteOrNull(accountsData?.netWorth) : null;
  const netWorthWorking = workingOf(accountsData, "netWorthWorking");
  const homeEstimate = hasAccounts ? finiteOrNull(accountsData?.homeEstimate) : null;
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

  const cardOf: Partial<Record<DashboardWidgetKey, ReactNode>> = {
    budget: <BudgetWidget data={budgetData} />,
    debt: <DebtWidget data={debtData} graph={cardLines?.debt} />,
    savings: <SavingsWidget data={savingsData} graph={cardLines?.savings} />,
    pension: <PensionWidget data={pensionData} graph={cardLines?.pension} />,
    mortgage: <MortgageWidget data={mortgageData} graph={cardLines?.mortgage} />,
    tax: <TaxWidget data={taxData} />,
  };
  // The tax card's "Unverified estimate" sentence opens from its own badge (H3); the page's one
  // projection notice stays at the foot of the cards while a card shows an estimate.
  const showsEstimate: Partial<Record<DashboardWidgetKey, boolean>> = {
    debt: debtCardShowsEstimate(debtData),
    tax: taxCardShowsEstimate(taxData),
    savings: Boolean(cardLines?.savings?.estimate),
    pension: Boolean(cardLines?.pension?.estimate),
    mortgage: Boolean(cardLines?.mortgage?.estimate),
  };
  // The debt card's figure is a date, which it leaves out while a rate is missing.
  const debtDate = debtCardShowsEstimate(debtData) ? debtData?.debtFreeDate : null;
  const dataOf = new Map<DashboardWidgetKey, unknown>([
    ["budget", budgetKnown ? budgetData : null],
    ["savings", savingsData],
    ["pension", pensionData],
    ["mortgage", mortgageData],
    ["tax", taxData],
  ]);
  const figureOf = (key: DashboardWidgetKey): ListedFigure | null =>
    key === "debt" && debtDate
      ? { figure: debtDate, badge: "estimate" }
      : sectionFigure(key, dataOf.get(key));
  const cards = HOME_SECTION_ORDER.filter((key) => enabledPages.includes(key)).map((key) => ({
    key,
    card: hasData(key) ? cardOf[key] : null,
    figure: hasData(key) ? figureOf(key) : null,
    showsEstimate: Boolean(showsEstimate[key]),
  }));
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

  const isHousehold = householdView !== null && household.mode === "household";

  return (
    <PageBody
      className={dashboardPage()}
      data-testid="dashboard-page"
      data-wide-page=""
      id="dashboard-page"
    >
      <PageHeader
        actions={
          isHousehold || isArranging ? undefined : (
            <Button
              data-testid={CHANGE_PAGE_ID}
              id={CHANGE_PAGE_ID}
              pending={board.isSlow}
              size="sm"
              variant="outline"
              onClick={arrange}
            >
              <Icon icon={SlidersHorizontal} size="sm" stamp="small" />
              {HOME_ARRANGE.start}
            </Button>
          )
        }
        titleAside={<PageHelp page="home" />}
        className={dashboardHeader()}
        // The page icon, empty or filled in; the empty state has none, so one is in view.
        illustration="empty-goals"
        title={HOME.title}
      />

      {householdView ? (
        <HouseholdViewSwitch
          opening={household.opening}
          value={household.mode}
          onChange={household.changeMode}
        />
      ) : null}

      {isHousehold ? (
        household.View ? (
          <household.View data={householdView} />
        ) : (
          <HouseholdViewWait failed={household.failed} onRetry={household.retry} />
        )
      ) : (
        <>
          {waitingApps.length > 0 ? (
            <WaitingAppRow waiting={waitingApps} />
          ) : (
            <WaitingImportsRow waiting={waitingImports} />
          )}
          {/* The monthly check-in, when due, first under the page header (H2). */}
          {checkInShows && checkIn ? <CheckInRow {...checkIn} /> : null}

          {finishSetupAt ? <FinishSetupRow to={finishSetupAt} /> : null}

          {ukRules ? <TaxRatesStatusBanner {...ratesContext} /> : null}

          {finishSetupAt ? null : (
            <div className={housekeepingGroup()}>
              <SetupChecklist
                {...checklistProps}
                anotherNoticeShows={
                  checkInShows || waitingImports > 0 || waitingApps.length > 0 || offersFigures
                }
                completedSteps={effectiveCompletedSteps}
                enabledPages={enabledPages}
                // Saved on the profile (decision 13).
                dismissed={Boolean(checklistProps.dismissed || profile.setupChecklistDismissed)}
                onDismiss={persistVisibility ? dismissChecklist : undefined}
                onSkipStep={handleSkipChecklistStep}
                skipError={checklistError}
              />
            </div>
          )}

          {arrangeFailed ? <InlineAlert tone="danger">{HOME_ARRANGE.notReady}</InlineAlert> : null}
          {/* The net worth card heads the page, full width, with the cards and charts straight
              after it (Marc, 20 Dec 2026, H2). */}
          <HomeBoard
            accountsOpen={accountsListOn}
            basis={[basis.countProperty, basis.countStudentLoan, basis.countPension].join()}
            cards={cards}
            charts={persistVisibility ? charts : null}
            extraCards={extraCards}
            isArranging={isArranging}
            parts={board.Late}
            saved={profile}
            onArranging={setIsArranging}
            onSave={persistVisibility ? (change) => updateProfile(change) : null}
          >
            {delta ? (
              <HeroFigure
                aside={trendAside}
                cardLink={historyLink}
                cornerActions={editButton}
                delta={delta}
                frameValue={(value) => <SharedFigure name="net-worth">{value}</SharedFigure>}
                label={heroLabel}
                saved
                figureKey="netWorth"
                value={netWorth}
                valueFormat={{ fractionDigits: 0 }}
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
                    <Button asChild flush="start" size="sm" variant="ghost">
                      <Link to="/app/accounts">{HOME.addAccount}</Link>
                    </Button>
                  ) : undefined
                }
                emptyPrompt={accountsListOn ? HERO_EMPTY_PROMPT : HERO_EMPTY_PROMPT_ACCOUNTS_CLOSED}
                frameValue={(value) => <SharedFigure name="net-worth">{value}</SharedFigure>}
                label={heroLabel}
                saved
                figureKey="netWorth"
                value={netWorth}
                valueFormat={{ fractionDigits: 0 }}
                working={heroWorking}
                workingId="home-net-worth-working"
              />
            )}

            {offersFigures ? (
              <Suspense fallback={null}>
                <BringFiguresOffer />
              </Suspense>
            ) : null}
          </HomeBoard>
        </>
      )}
    </PageBody>
  );
};

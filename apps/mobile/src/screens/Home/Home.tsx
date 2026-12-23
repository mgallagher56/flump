import { ACCOUNTS } from "@flump/copy/accounts";
import { changeLine, HOME, STRIP } from "@flump/copy/home";
import { WORK_LOG_ROW } from "@flump/copy/invoicing";
import type { ChecklistStepKey } from "@flump/finance-engine/onboarding";
import { useContext, useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { asideWidth } from "../../components/HeroFigure/HeroFigure.styles";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { NetWorthBasisLine } from "../../components/NetWorthBasisLine/NetWorthBasisLine";
import { NetWorthTrendBars } from "../../components/NetWorthTrendBars/NetWorthTrendBars";
import {
  TREND_PLOT_HEIGHT,
  trendFillHeight,
} from "../../components/NetWorthTrendBars/NetWorthTrendBars.styles";
import { PageGrid } from "../../components/PageGrid/PageGrid";
import { Screen } from "../../components/Screen/Screen";
import { SetupChecklist } from "../../components/SetupChecklist/SetupChecklist";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { useUkRules } from "../../country/ukRules";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { isFeatureOn, useFeatures } from "../../data/features";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { checkInRow } from "../../features/check-in/checkInFlow";
import { londonToday } from "../../features/check-in/useCheckInData";
import type { CheckInDataState } from "../../features/check-in/useCheckInData";
import { useHomeData } from "../../features/home/useHomeData";
import type { HomeDataState } from "../../features/home/useHomeData";
import { useSetupChecklist } from "../../features/home/useSetupChecklist";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { ShellContext } from "../../navigation/shell";
import { HideAmountsContext, useHideAmountsHere } from "../../theme/hideAmounts";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Home.styles";

/** Home sits under the tab header and above the tab bar, which pad the top and bottom. */
const TAB_EDGES = ["right", "left"] as const;

export interface HomeProps {
  /** Sign out, offered by the terms screen; otherwise it lives in the More list (S4). */
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  onOpenCheckIn: () => void;
  /** Net worth history (S6), opened from the trend bars and the link under them. */
  onOpenHistory: () => void;
  /**
   * Your accounts, from the link under the hero: Accounts is not a default tab (owner, 12 Dec
   * 2026), so Home is its main way in beside More.
   */
  onOpenAccounts: () => void;
  /** Opens the app's net worth choices (Settings, E12 S9). */
  onChangeWhatCounts: () => void;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does. */
  onAddEstimate: () => void;
  /** Opens the Budget tab's setup wizard to add a budget. */
  onAddBudget: () => void;
  /** Opens the Budget tab's setup wizard to add spending. */
  onAddSpending: () => void;
  /** Opens a setup checklist step's page in the app (E12 S15). */
  onOpenSetupStep: (key: ChecklistStepKey) => void;
  /**
   * Opens Work log and invoicing at its add sheet, from the "Log work" row. The row shows only when
   * this is given: the route passes it for people who have the invoicing switch on (web's
   * rule).
   */
  onLogWork?: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * The Home tab (E12 S5, plan 9.8; the strip since S5b, 9.8b): the net worth hero with its change
 * and trend bars, the line saying what the figure leaves out, the rates notice when one is due, the
 * two-figure strip, then the check-in row when one is due and the "Log work" row for people who
 * work for themselves. Offline is the shell's (the route shows
 * `Offline`); terms and setup are their own screens in the tab. With Hide amounts on (E12 S18)
 * every amount here, saved figures offline included, is the mask.
 *
 * On a wide tablet window (tablet plan, piece 3) the page runs wide: the trend bars sit beside the
 * figure and the check-in and Log work rows side by side. Under 840 it is the phone's page.
 */
export function Home({
  onSignOut,
  onOpenCheckIn,
  onOpenHistory,
  onOpenAccounts,
  onChangeWhatCounts,
  onAddAccount,
  onAddEstimate,
  onAddBudget,
  onAddSpending,
  onOpenSetupStep,
  onLogWork,
  marketingOrigin,
  now = () => new Date(),
}: HomeProps) {
  const { home, checkIn } = useHomeData(now);
  const { refreshAll } = useCheckInQueries();
  // Pull to refresh reads again everything Home shows: the check-in's four reads and the budget.
  const budget = useBudgetEntriesQuery();
  const onRefresh = () => Promise.all([refreshAll(), budget.refetch()]).then(() => undefined);
  const amounts = useHideAmountsHere();
  // The terms changed while signed in (PR #939): every read is refused until they are agreed.
  if (home.status === "error" && home.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={home.retry}
        onSignOut={onSignOut}
        edges={TAB_EDGES}
      />
    );
  }
  return (
    <HideAmountsContext.Provider value={amounts}>
      <HomeBody
        home={home}
        checkIn={checkIn}
        onOpenCheckIn={onOpenCheckIn}
        onOpenHistory={onOpenHistory}
        onOpenAccounts={onOpenAccounts}
        onRefresh={onRefresh}
        onChangeWhatCounts={onChangeWhatCounts}
        onAddAccount={onAddAccount}
        onAddEstimate={onAddEstimate}
        onAddBudget={onAddBudget}
        onAddSpending={onAddSpending}
        onOpenSetupStep={onOpenSetupStep}
        onLogWork={onLogWork}
        now={now}
      />
    </HideAmountsContext.Provider>
  );
}

/**
 * Says once that a change to an account was kept on this phone, when the form goes back here (an
 * estimate's mortgage link from Home, or an edit opened by a link). Its own component, so the
 * notice is taken only where the Toast shows, never under the terms or not-set-up screens.
 */
function KeptNotice() {
  const kept = useKeptAccountNotice();
  return kept ? <Toast key={kept.count} message={kept.message} testID="home-kept" /> : null;
}

function HomeBody({
  home,
  checkIn,
  onOpenCheckIn,
  onOpenHistory,
  onOpenAccounts,
  onRefresh,
  onChangeWhatCounts,
  onAddAccount,
  onAddEstimate,
  onAddBudget,
  onAddSpending,
  onOpenSetupStep,
  onLogWork,
  now,
}: {
  home: HomeDataState;
  checkIn: CheckInDataState;
  onOpenCheckIn: () => void;
  onOpenHistory: () => void;
  onOpenAccounts: () => void;
  onRefresh: () => Promise<void>;
  onChangeWhatCounts: () => void;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does. */
  onAddEstimate: () => void;
  onAddBudget: () => void;
  onAddSpending: () => void;
  onOpenSetupStep: (key: ChecklistStepKey) => void;
  onLogWork?: () => void;
  now: () => Date;
}) {
  const offline = useContext(ShellContext)?.offline ?? false;
  const ukRules = useUkRules();
  const checklist = useSetupChecklist({ offline });
  // Links lead only to areas open to this person (rollout flags), as on web's Home.
  const features = useFeatures({ enabled: !offline });
  const open: HomeAreas = {
    accounts: isFeatureOn(features, "accountsList"),
    history: isFeatureOn(features, "netWorthHistory"),
  };
  // Nothing for 200 ms, then blocks the hero's and the strip's size for at least 400 ms, on one
  // timer so both arrive together. A refetch keeps what is shown.
  const skeleton = useDelayedLoading(home.status === "loading");
  if (home.status === "notSetUp") {
    return <NotSetUp edges={TAB_EDGES} />;
  }
  const row = isFeatureOn(features, "checkIn") ? checkInRow(checkIn, londonToday(now())) : null;
  return (
    <Screen edges={TAB_EDGES} column="wide" testID="home" onRefresh={onRefresh}>
      <KeptNotice />
      {/* Above the hero, where web's dashboard puts TaxRatesStatusBanner (HomeDashboard). */}
      {ukRules && home.status === "ready" && home.strip.status === "ready" ? (
        <TaxRatesStatusBanner rates={home.strip.value.ratesNotice} />
      ) : null}
      <NetWorth
        home={home}
        open={open}
        skeleton={skeleton}
        onOpenHistory={onOpenHistory}
        onOpenAccounts={onOpenAccounts}
        onChangeWhatCounts={onChangeWhatCounts}
        onAddAccount={onAddAccount}
        onAddEstimate={onAddEstimate}
      />
      <Strip
        home={home}
        onAddBudget={onAddBudget}
        onAddSpending={onAddSpending}
        skeleton={skeleton}
      />
      {/* Web's housekeeping group: the setup checklist, then the check-in row. */}
      {home.status === "ready" && checklist ? (
        <SetupChecklist
          {...checklist.inputs}
          dismissed={checklist.dismissed}
          skipError={checklist.skipError}
          anotherNoticeShows={row !== null}
          offline={offline}
          onOpenStep={onOpenSetupStep}
          onSkipStep={checklist.onSkipStep}
          onDismiss={checklist.onDismiss}
        />
      ) : null}
      <Rows row={row} onOpenCheckIn={onOpenCheckIn} onLogWork={onLogWork} />
    </Screen>
  );
}

/**
 * The check-in and Log work rows: side by side on a wide page (`PageGrid`, a lone one across the
 * row), each straight on the page elsewhere, as on a phone. Only rows that show are given, so the
 * grid never keeps a cell for nothing. The setup checklist stays above them, full width: it can
 * hide itself and holds whether it is open, which a grid cell would lose when the page turns.
 *
 * Crossing 840 swaps the plain rows for the grid, so both rows are drawn afresh: that loses nothing,
 * as each is a heading, a line and a button that hold no state. Keep it so: a row that holds state
 * belongs above the grid, as the checklist does.
 */
function Rows({
  row,
  onOpenCheckIn,
  onLogWork,
}: {
  row: ReturnType<typeof checkInRow>;
  onOpenCheckIn: () => void;
  onLogWork?: () => void;
}) {
  const { wide } = usePageLayout();
  const cells = [
    row ? <CheckInRow key="check-in" row={row} onOpen={onOpenCheckIn} fill={wide} /> : null,
    // After the check-in row, as web's dashboard.
    onLogWork ? <WorkLogRow key="work-log" onOpen={onLogWork} fill={wide} /> : null,
  ].filter((cell) => cell !== null);
  if (!wide || cells.length === 0) {
    return cells;
  }
  return <PageGrid testID="home-rows">{cells}</PageGrid>;
}

/**
 * The two-figure strip under the hero, or its blocks while loading. Nothing
 * after a failed read: the hero's place says what went wrong, never the budget prompt.
 */
function Strip({
  home,
  onAddBudget,
  onAddSpending,
  skeleton,
}: {
  home: Exclude<HomeDataState, { status: "notSetUp" }>;
  onAddBudget: () => void;
  onAddSpending: () => void;
  skeleton: boolean;
}) {
  if (home.status === "error") {
    return null;
  }
  if (home.status === "loading" || skeleton) {
    return skeleton ? (
      <KpiStrip loading onAddBudget={onAddBudget} onAddSpending={onAddSpending} />
    ) : null;
  }
  if (home.strip.status === "outOfStep") {
    // Only the strip's own facts could not be read: the hero and the check-in row stay.
    return (
      <ErrorState
        heading={STRIP.loadErrorHeading}
        body={CHECK_IN.loadErrorOutOfStepBody}
        retryLabel={CHECK_IN.tryAgain}
        testID="kpi-strip-error"
        retryTestID="kpi-strip-retry"
        onRetry={home.strip.retry}
      />
    );
  }
  return (
    <KpiStrip strip={home.strip.value} onAddBudget={onAddBudget} onAddSpending={onAddSpending} />
  );
}

/** The hero and its one line, or what stands in for them while loading or after a failed read. */
/** Which of Home's ways into other areas are open (rollout flags). */
interface HomeAreas {
  accounts: boolean;
  history: boolean;
}

function NetWorth({
  home,
  open,
  skeleton,
  onOpenHistory,
  onOpenAccounts,
  onChangeWhatCounts,
  onAddAccount,
  onAddEstimate,
}: {
  home: Exclude<HomeDataState, { status: "notSetUp" }>;
  open: HomeAreas;
  skeleton: boolean;
  onOpenHistory: () => void;
  onOpenAccounts: () => void;
  onChangeWhatCounts: () => void;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does. */
  onAddEstimate: () => void;
}) {
  // Saved figures shown offline (E12 S7): adding writes, so no way in is offered.
  const offline = useContext(ShellContext)?.offline ?? false;
  // On a wide page the bars are the hero's aside, beside the figure and larger.
  const layout = usePageLayout();
  const { wide } = layout;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { fontScale } = useWindowDimensions();
  if (home.status === "error") {
    // Never "Add an account" or £0 for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={CHECK_IN.loadErrorHeading}
        body={
          home.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="home-error"
        retryTestID="home-retry"
        onRetry={home.retry}
      />
    );
  }
  if (home.status === "loading" || skeleton) {
    return skeleton ? (
      <HeroFigure
        label={HOME.heroLabel}
        value={null}
        loading
        loadingLabel={HOME.loading}
        // Room for the trend bars, which every household with a recorded month has: a hero
        // without them (no check-in yet) is that much shorter when it arrives. On a wide page, the
        // height the filling bars take in the aside's width, worked out as they lay it out.
        loadingSlotHeight={
          wide
            ? trendFillHeight(theme, asideWidth(theme, layout, fontScale), fontScale)
            : TREND_PLOT_HEIGHT
        }
        loadingSlotAside
        testID="home-hero-loading"
      />
    ) : null;
  }
  const { hero } = home;
  if (!hero) {
    return (
      <>
        <HeroFigure
          label={HOME.heroLabel}
          value={null}
          emptyPrompt={open.accounts ? HOME.emptyPrompt : HOME.emptyPromptAccountsClosed}
          emptyAction={
            offline || !open.accounts
              ? undefined
              : {
                  label: HOME.addAccount,
                  onPress: onAddAccount,
                  testID: "home-add-account",
                }
          }
          testID="home-empty"
        />
        {home.hasClosed && open.history ? (
          <Button
            label={ACCOUNTS.seeHowItHasChanged}
            variant="link"
            size="inline"
            accessibilityRole="link"
            testID="home-view-history"
            onPress={onOpenHistory}
          />
        ) : null}
      </>
    );
  }
  return (
    <>
      <HeroFigure
        label={hero.homeCounted ? HOME.heroLabelWithHome : HOME.heroLabel}
        value={hero.netWorth}
        change={hero.change ? changeLine(hero.change, hero.currentMonth) : null}
        working={hero.working}
        // A tap on a bar names its month and figure; history is the link below (Marc, 10 Dec
        // 2026, in place of plan 9.9's touch on the bars opening history). Under the figure on a
        // phone, as the hero's children were.
        aside={
          hero.trend ? (
            <NetWorthTrendBars trend={hero.trend} fill={wide} drawOnce="home-net-worth" />
          ) : null
        }
        testID="home-hero"
      />
      {open.accounts || (hero.trend && open.history) ? (
        <View style={styles.heroLinks} testID="home-hero-links">
          {open.accounts ? (
            <Button
              label={HOME.yourAccounts}
              variant="link"
              size="inline"
              accessibilityRole="link"
              testID="home-open-accounts"
              onPress={onOpenAccounts}
            />
          ) : null}
          {hero.trend && open.history ? (
            <Button
              label={ACCOUNTS.seeHowItHasChanged}
              variant="link"
              size="inline"
              accessibilityRole="link"
              testID="home-view-history"
              onPress={onOpenHistory}
            />
          ) : null}
        </View>
      ) : null}
      <NetWorthBasisLine
        leftOut={hero.leftOut}
        onChangeWhatCounts={onChangeWhatCounts}
        onAddEstimate={offline || !open.accounts ? undefined : onAddEstimate}
      />
    </>
  );
}

/**
 * Web's `WorkLogRow`: one line and one button that opens Work log and invoicing at its add sheet
 * (owner choice, 10 Dec 2026).
 */
function WorkLogRow({ onOpen, fill }: { onOpen: () => void; fill: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Card testID="work-log-row" style={fill ? styles.fillCell : undefined}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {WORK_LOG_ROW.heading}
      </Text>
      <Text color="secondary">{WORK_LOG_ROW.line}</Text>
      <Button label={WORK_LOG_ROW.action} testID="work-log-row-action" onPress={onOpen} />
    </Card>
  );
}

/**
 * The way into the monthly check-in, as web's dashboard row: one line and one button, only while
 * this month's check-in is due. "Continue check-in" comes from the engine's
 * `selectCheckInPartDone`, never worked out here.
 */
function CheckInRow({
  row,
  onOpen,
  fill,
}: {
  row: NonNullable<ReturnType<typeof checkInRow>>;
  onOpen: () => void;
  /** As tall as its grid row, on a wide page. */
  fill: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Card testID="check-in-row" style={fill ? styles.fillCell : undefined}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {CHECK_IN.rowHeading}
      </Text>
      <Text color="secondary">{row.line}</Text>
      <Button label={row.action} testID="check-in-row-action" onPress={onOpen} />
    </Card>
  );
}

import { ACCOUNTS } from "@flump/copy/accounts";
import { changeLine, FINISH_SETUP, HOME } from "@flump/copy/home";
import { HOME_CARDS_ERROR } from "@flump/copy/homeCards";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { WORK_LOG_ROW } from "@flump/copy/invoicing";
import { ONBOARDING_APP } from "@flump/copy/onboarding";
import { PROFILE } from "@flump/copy/settings";
import { netWorthChoicesAvailable } from "@flump/finance-engine/net-worth";
import type { ChecklistStepKey } from "@flump/finance-engine/onboarding";
import { useContext, useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import type { LayoutRectangle } from "react-native";
import { AiSetUpOffer } from "../../components/AiSetUpOffer/AiSetUpOffer";
import { BottomSheet } from "../../components/BottomSheet/BottomSheet";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { asideWidth } from "../../components/HeroFigure/HeroFigure.styles";
import { Icon } from "../../components/Icon/Icon";
import {
  NetWorthSwitches,
  netWorthChoicesOffered,
} from "../../components/NetWorthSwitches/NetWorthSwitches";
import { NetWorthTrendBars } from "../../components/NetWorthTrendBars/NetWorthTrendBars";
import {
  TREND_PLOT_HEIGHT,
  trendFillHeight,
} from "../../components/NetWorthTrendBars/NetWorthTrendBars.styles";
import { OrbCluster } from "../../components/OrbCluster/OrbCluster";
import { rowBubble } from "../../components/OrbCluster/pageBubbles";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Screen } from "../../components/Screen/Screen";
import { SetupChecklist } from "../../components/SetupChecklist/SetupChecklist";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { WaitingAppCard } from "../../components/WaitingAppCard/WaitingAppCard";
import { CHECK_IN } from "../../copy/checkIn";
import { useUkRules } from "../../country/ukRules";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useAccounts } from "../../data/checkIn";
import { useCheckInQueries } from "../../data/checkIn";
import { isFeatureOn, useFeaturesRead } from "../../data/features";
import { useWaitingImports } from "../../data/imports";
import { useProfile, useSaveProfile } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import { useRefreshTaxRecords } from "../../data/taxRecords";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useMcpConnections } from "../../features/ai-connections/useMcpConnections";
import { useAiSetUpOffer } from "../../features/ai-set-up/useAiSetUpOffer";
import { checkInRow } from "../../features/check-in/checkInFlow";
import { londonToday } from "../../features/check-in/useCheckInData";
import type { CheckInDataState } from "../../features/check-in/useCheckInData";
import { useHomeCardLines } from "../../features/home/useHomeCardLines";
import { useHomeCards } from "../../features/home/useHomeCards";
import { useRefreshHomeCharts } from "../../features/home/useHomeChartData";
import { useHomeData } from "../../features/home/useHomeData";
import type { HomeDataState } from "../../features/home/useHomeData";
import { useHomeNotices } from "../../features/home/useHomeNotices";
import { useSetupChecklist } from "../../features/home/useSetupChecklist";
import { hasSeenIntro, introsSeenWith } from "../../features/intro/introProfile";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import type { IconName } from "../../navigation/navItems";
import { ShellContext } from "../../navigation/shell";
import { HideAmountsContext, useHideAmountsHere } from "../../theme/hideAmounts";
import { PageSideContext, usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Home.styles";
import { HomeSections } from "./HomeSections";
import type { OpenHomeCard } from "./HomeSections";

const HOLDING = { status: "loading" } as const;

/** Home sits under the tab header and above the tab bar, which pad the top and bottom. */
const TAB_EDGES = ["right", "left"] as const;

export interface HomeProps {
  /** Sign out, offered by the terms screen; otherwise it lives in More (S4). */
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  onOpenCheckIn: () => void;
  /** Opens the imports waiting for review. */
  onOpenImports: () => void;
  /** Net worth history (S6), opened from the trend bars and the link under them. */
  onOpenHistory: () => void;
  /**
   * Your accounts, from the link under the hero: Accounts is not a default tab (owner, 12 Dec
   * 2026), so Home is its main way in beside More.
   */
  onOpenAccounts: () => void;
  onOpenCard: OpenHomeCard;
  /** Opens Connect AI, from the notice while an AI app waits for approval. */
  onOpenConnectAi: () => void;
  /** Opens the person's plan, from the note that a chart is part of Flump Plus. */
  onOpenPlan: () => void;
  onOpenAiSetUp?: () => void;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does. */
  onAddEstimate: () => void;
  /** Opens the Budget tab's setup wizard to add a budget. */
  onAddBudget: () => void;
  /** Opens a setup checklist step's page in the app (E12 S15). */
  onOpenSetupStep: (key: ChecklistStepKey) => void;
  /** Opens set-up, for someone using Flump before finishing it. */
  onFinishSetup: () => void;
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
 * The Home tab (E12 S5, plan 9.8), in web's order: the check-in row when one is due, the rates
 * notice, the setup checklist, the net worth hero with its change and trend bars, the section cards
 * the person chose, then the "Log work" row for people who work for themselves. Offline is the shell's (the route shows
 * `Offline`); terms and setup are their own screens in the tab. With Hide amounts on (E12 S18)
 * every amount here, saved figures offline included, is the mask.
 *
 * On a wide tablet window (tablet plan, piece 3) the page runs wide: the trend bars sit beside the
 * figure.
 */
export function Home({
  onSignOut,
  onOpenCheckIn,
  onOpenImports,
  onOpenHistory,
  onOpenAccounts,
  onOpenConnectAi,
  onOpenPlan,
  onOpenAiSetUp,
  onAddAccount,
  onAddEstimate,
  onAddBudget,
  onOpenCard,
  onOpenSetupStep,
  onFinishSetup,
  onLogWork,
  marketingOrigin,
  now = () => new Date(),
}: HomeProps) {
  const { home, checkIn } = useHomeData(now);
  const { refreshAll } = useCheckInQueries();
  // Pull to refresh reads again everything Home shows: the check-in's reads, the budget and the tax records.
  const budget = useBudgetEntriesQuery();
  const refreshTax = useRefreshTaxRecords();
  const refreshCharts = useRefreshHomeCharts();
  const onRefresh = () =>
    Promise.all([refreshAll(), budget.refetch(), refreshTax(), refreshCharts()]).then(
      () => undefined,
    );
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
        onOpenImports={onOpenImports}
        onOpenHistory={onOpenHistory}
        onOpenAccounts={onOpenAccounts}
        onOpenConnectAi={onOpenConnectAi}
        onOpenPlan={onOpenPlan}
        onOpenAiSetUp={onOpenAiSetUp}
        onRefresh={onRefresh}
        onAddAccount={onAddAccount}
        onAddEstimate={onAddEstimate}
        onAddBudget={onAddBudget}
        onOpenCard={onOpenCard}
        onOpenSetupStep={onOpenSetupStep}
        onFinishSetup={onFinishSetup}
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

function AiSetUpNotice({ onOpen }: { onOpen: () => void }) {
  const save = useSaveProfile();
  const profile = useProfile({ enabled: false }).data;
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const notNow = async () => {
    setSaving(true);
    setFailed(false);
    const result = await save({ introsSeen: introsSeenWith(profile, "aiSetUp") }, { online: true });
    setSaving(false);
    setFailed(result === "failed" || result === "conflict");
  };
  return (
    <AiSetUpOffer saving={saving} failed={failed} onOpen={onOpen} onNotNow={() => void notNow()} />
  );
}

function HomeBody({
  home,
  checkIn,
  onOpenCheckIn,
  onOpenImports,
  onOpenHistory,
  onOpenAccounts,
  onOpenConnectAi,
  onOpenPlan,
  onOpenAiSetUp,
  onRefresh,
  onAddAccount,
  onAddEstimate,
  onAddBudget,
  onOpenCard,
  onOpenSetupStep,
  onFinishSetup,
  onLogWork,
  now,
}: {
  home: HomeDataState;
  checkIn: CheckInDataState;
  onOpenCheckIn: () => void;
  onOpenImports: () => void;
  onOpenHistory: () => void;
  onOpenAccounts: () => void;
  onOpenConnectAi: () => void;
  onOpenPlan: () => void;
  onOpenAiSetUp?: () => void;
  onRefresh: () => Promise<void>;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does. */
  onAddEstimate: () => void;
  onAddBudget: () => void;
  onOpenCard: OpenHomeCard;
  onOpenSetupStep: (key: ChecklistStepKey) => void;
  onFinishSetup: () => void;
  onLogWork?: () => void;
  now: () => Date;
}) {
  const offline = useContext(ShellContext)?.offline ?? false;
  const ukRules = useUkRules();
  const checklistRead = useSetupChecklist({ offline });
  const profile = useProfile({ enabled: !offline }).data;
  const saves = useProfileSaves();
  const { cards, taxRecords } = useHomeCards(home, offline);
  const lines = useHomeCardLines(home, checkIn, cards);
  // Links lead only to areas open to this person (rollout flags), as on web's Home.
  const { features, unread: featuresUnread } = useFeaturesRead({ enabled: !offline });
  const imports = useWaitingImports({ features, online: !offline, early: true });
  // Read beside the flags, not after them, so Home waits for one answer's time and not two.
  const readsApps = !offline && isFeatureOn(features, "connectAi");
  const connected = useMcpConnections({ online: readsApps });
  const areasUnknown = features === null && !featuresUnread;
  const notices = useHomeNotices({
    ready: home.status === "ready",
    waiting: {
      features: featuresUnread,
      apps: !areasUnknown && readsApps && connected.apps === null,
      imports: !areasUnknown && imports.unread,
      checklist: checklistRead === null,
    },
  });
  const checklist = notices.missed.has("checklist") ? null : checklistRead;
  const areasMissed = notices.missed.has("features");
  const appWaits =
    features !== null &&
    readsApps &&
    !areasMissed &&
    !notices.missed.has("apps") &&
    (connected.apps ?? []).some((app) => app.status === "pending");
  const importsWaiting = areasMissed || notices.missed.has("imports") ? 0 : imports.waiting;
  const canOfferAiSetUp =
    onOpenAiSetUp !== undefined &&
    !offline &&
    profile?.onboardingCompleted === true &&
    Array.isArray(profile.introsSeen) &&
    !hasSeenIntro(profile, "aiSetUp") &&
    connected.apps !== null &&
    !connected.loadFailed &&
    !connected.apps.some((app) => app.status !== "revoked") &&
    !notices.missed.has("imports") &&
    !imports.unread &&
    importsWaiting === 0;
  const offersAiSetUp = useAiSetUpOffer(features, { offline, wanted: canOfferAiSetUp }).open;
  const open: HomeAreas = {
    accounts: isFeatureOn(features, "accountsList"),
    history: isFeatureOn(features, "netWorthHistory"),
  };
  // Nothing for 200 ms, then blocks the hero's and the strip's size for at least 400 ms, on one
  // timer so both arrive together. A refetch keeps what is shown.
  const loading = home.status === "loading" || notices.hold;
  const skeleton = useDelayedLoading(loading);
  if (home.status === "notSetUp") {
    return <NotSetUp edges={TAB_EDGES} />;
  }
  // Here before set-up is finished (`useNeedsSetup`): the way back to it stands in for the check-in
  // and the checklist, which are about figures not added yet. Once any are, it goes and they show.
  const unfinished = profile?.onboardingCompleted === false;
  const added = Boolean(checklist?.inputs.hasAccounts || checklist?.inputs.hasBudget);
  const drawn = !loading && !skeleton;
  const row =
    (!unfinished || added) && isFeatureOn(features, "checkIn")
      ? checkInRow(checkIn, londonToday(now()))
      : null;
  return (
    <Screen
      edges={TAB_EDGES}
      column="wide"
      opensWithCard={home.status !== "error"}
      testID="home"
      onRefresh={() =>
        Promise.all([onRefresh(), imports.refresh(), connected.refresh()]).then(notices.catchUp)
      }
    >
      <KeptNotice />
      {/* Web's one notice at a time: a waiting AI app, a waiting import, then the check-in row. */}
      {!drawn ? null : appWaits ? (
        <WaitingAppCard apps={connected.apps} onOpen={onOpenConnectAi} />
      ) : importsWaiting > 0 ? (
        <WaitingImportsRow waiting={importsWaiting} onOpen={onOpenImports} />
      ) : row ? (
        <CheckInRow row={row} onOpen={onOpenCheckIn} />
      ) : offersAiSetUp && onOpenAiSetUp ? (
        <AiSetUpNotice onOpen={onOpenAiSetUp} />
      ) : null}
      {drawn && ukRules && cards ? <TaxRatesStatusBanner rates={cards.rates} /> : null}
      {drawn && unfinished && checklist && !added ? (
        <FinishSetupRow onOpen={onFinishSetup} offline={offline} />
      ) : null}
      {drawn && home.status === "ready" && checklist && (!unfinished || added) ? (
        <SetupChecklist
          {...checklist.inputs}
          dismissed={checklist.dismissed}
          skipError={checklist.skipError}
          anotherNoticeShows={row !== null || importsWaiting > 0 || appWaits || offersAiSetUp}
          offline={offline}
          onOpenStep={onOpenSetupStep}
          onSkipStep={checklist.onSkipStep}
          onDismiss={checklist.onDismiss}
        />
      ) : null}
      <NetWorth
        home={notices.hold ? HOLDING : home}
        open={open}
        skeleton={skeleton}
        profile={profile}
        saves={saves}
        onOpenHistory={onOpenHistory}
        onOpenAccounts={onOpenAccounts}
        onAddAccount={onAddAccount}
        onAddEstimate={onAddEstimate}
      />
      {home.status === "ready" && drawn ? (
        home.rows.status === "outOfStep" ? (
          <ErrorState
            heading={HOME_CARDS_ERROR}
            body={CHECK_IN.loadErrorOutOfStepBody}
            retryLabel={CHECK_IN.tryAgain}
            testID="home-sections-out-of-step"
            retryTestID="home-sections-retry"
            onRetry={home.rows.retry}
          />
        ) : cards ? (
          <HomeSections
            cards={cards}
            taxRecords={taxRecords}
            lines={lines}
            profile={profile ?? {}}
            saves={saves}
            features={features}
            offline={offline}
            accountsOpen={open.accounts}
            charts={{
              rows: home.rows.value,
              checkedIn:
                checkIn.status === "ready" &&
                checkIn.inputs.latestCompletedMonth === checkIn.inputs.month,
              onOpenPlan,
            }}
            onOpenCard={onOpenCard}
            onAddAccount={onAddAccount}
            onAddBudget={onAddBudget}
          />
        ) : null
      ) : null}
      {onLogWork ? <WorkLogRow onOpen={onLogWork} /> : null}
    </Screen>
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
  profile,
  saves,
  onOpenHistory,
  onOpenAccounts,
  onAddAccount,
  onAddEstimate,
}: {
  home: Exclude<HomeDataState, { status: "notSetUp" }>;
  open: HomeAreas;
  skeleton: boolean;
  profile: AppProfile | null | undefined;
  saves: ProfileSaves;
  onOpenHistory: () => void;
  onOpenAccounts: () => void;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does. */
  onAddEstimate: () => void;
}) {
  // Saved figures shown offline (E12 S7): adding writes, so no way in is offered.
  const offline = useContext(ShellContext)?.offline ?? false;
  // On a wide page the bars are the hero's aside, beside the figure and larger.
  const layout = usePageLayout();
  const side = useContext(PageSideContext);
  const { wide } = layout;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { fontScale } = useWindowDimensions();
  const accounts = useAccounts({ enabled: !offline });
  const [editing, setEditing] = useState(false);
  // Where the links are, so the bubble beside them keeps clear.
  const [linksRow, setLinksRow] = useState<LayoutRectangle | null>(null);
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
  const choices = accounts.data ? netWorthChoicesAvailable(accounts.data) : null;
  const homeValueMissing = hero.leftOut.includes("homeValueMissing");
  const { working } = hero;
  const showsLinks = open.accounts || (hero.trend !== null && open.history);
  return (
    <View style={styles.heroBlock}>
      {showsLinks && linksRow ? (
        <OrbCluster
          orbs={rowBubble("home", linksRow, {
            contentWidth: layout.contentWidth,
            side,
            gap: theme.spacing["density.gap"],
          })}
          width={layout.contentWidth}
          quiet
          testID="home-links-bubble"
        />
      ) : null}
      <HeroFigure
        label={hero.homeCounted ? HOME.heroLabelWithHome : HOME.heroLabel}
        value={hero.netWorth}
        change={hero.change ? changeLine(hero.change, hero.currentMonth) : null}
        working={
          homeValueMissing && working.kind === "sum"
            ? { ...working, notes: [...(working.notes ?? []), HOME.homeValueMissing] }
            : working
        }
        cornerAction={
          !offline && netWorthChoicesOffered(choices)
            ? {
                label: HOME.changeWhatCounts,
                icon: "pencil",
                onPress: () => setEditing(true),
                testID: "home-net-worth-edit",
              }
            : undefined
        }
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
      {showsLinks ? (
        <View
          style={styles.heroLinks}
          onLayout={(event) => setLinksRow(event.nativeEvent.layout)}
          testID="home-hero-links"
        >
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
      <BottomSheet
        visible={editing}
        title={PROFILE.netWorthTitle}
        onClose={() => setEditing(false)}
        testID="home-net-worth-sheet"
      >
        <Text color="secondary">{PROFILE.netWorthHelper}</Text>
        <NetWorthSwitches profile={profile ?? {}} choices={choices} saves={saves} />
        <SaveFailure message={saves.errors.netWorth} testID="home-net-worth-error" />
        {homeValueMissing ? (
          <>
            <Text textStyle="body.sm" color="secondary">
              {HOME.homeValueMissing}
            </Text>
            {open.accounts ? (
              <Button
                label={HOME.addEstimate}
                variant="link"
                size="inline"
                accessibilityRole="link"
                testID="home-add-estimate"
                onPress={() => {
                  setEditing(false);
                  onAddEstimate();
                }}
              />
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </View>
  );
}

/** The sign that an AI app's import waits for review, as web's `WaitingImportsRow`. */
function WaitingImportsRow({ waiting, onOpen }: { waiting: number; onOpen: () => void }) {
  return (
    <NoticeRow
      icon="inbox"
      heading={WAITING_IMPORTS.heading}
      line={WAITING_IMPORTS.line(waiting)}
      action={WAITING_IMPORTS.action(waiting)}
      actionRole="link"
      testID="imports-waiting"
      onPress={onOpen}
    />
  );
}

/**
 * Web's `WorkLogRow`: one line and one button that opens Work log and invoicing at its add sheet
 * (owner choice, 10 Dec 2026).
 */
function WorkLogRow({ onOpen }: { onOpen: () => void }) {
  return (
    <Card testID="work-log-row">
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
}: {
  row: NonNullable<ReturnType<typeof checkInRow>>;
  onOpen: () => void;
}) {
  return (
    <NoticeRow
      icon="calendar-check"
      heading={CHECK_IN.rowHeading}
      line={row.line}
      action={row.action}
      testID="check-in-row"
      onPress={onOpen}
    />
  );
}

/** Home's one notice at the top of the page: an icon, a line and a small button. */
function NoticeRow({
  icon,
  heading,
  line,
  action,
  actionRole,
  testID,
  onPress,
}: {
  icon: IconName;
  /** Read out before the line, never drawn. */
  heading: string;
  line: string;
  action: string;
  actionRole?: "link";
  testID: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  return (
    <Card
      padding="sm"
      style={[styles.checkIn, largeText ? styles.checkInLarge : null]}
      testID={testID}
    >
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${heading}. ${line}`}
        style={styles.checkInWords}
      >
        <Icon name={icon} size="md" color="secondary" />
        <Text textStyle="body.sm" color="secondary" style={styles.checkInLine}>
          {line}
        </Text>
      </View>
      <Button
        label={action}
        accessibilityRole={actionRole}
        variant="outline"
        size="sm"
        testID={`${testID}-action`}
        onPress={onPress}
      />
    </Card>
  );
}

/**
 * The way back to set-up for someone who went straight to an area that needs no figures (web's
 * `FinishSetupRow`). It goes once set-up is finished. Setting up needs a connection.
 */
function FinishSetupRow({ onOpen, offline }: { onOpen: () => void; offline: boolean }) {
  return (
    <Card testID="finish-setup-row">
      <Text>{FINISH_SETUP.line}</Text>
      <Button
        label={FINISH_SETUP.action}
        disabled={offline}
        testID="finish-setup-row-action"
        onPress={onOpen}
      />
      {offline ? <Text color="secondary">{ONBOARDING_APP.offline}</Text> : null}
    </Card>
  );
}

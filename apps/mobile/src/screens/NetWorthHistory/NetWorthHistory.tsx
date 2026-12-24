import {
  ACCOUNTS,
  basisSentence,
  changeByAccountCaption,
  changeMonths,
  fewMonthsPrompt,
  formatMonth,
  formatSignedChange,
  HISTORY,
  historyChange,
  historyChartSummary,
  historySourceLabel,
  nextCheckInLine,
  notRecordedPrompt,
  pounds,
  recordedForSentence,
  SHOW_DATA,
  sentences,
  spokenChange,
} from "@flump/copy/accounts";
import { OVER_TIME } from "@flump/copy/historyOverTime";
import { YOUR_YEAR } from "@flump/copy/yourYear";
import { monthNetWorthWorking } from "@flump/finance-engine/accounts";
import { useContext, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { ChartFigure, SAID_BY_CHART } from "../../components/ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../components/DataList/DataList";
import { EarlierMonthForm } from "../../components/EarlierMonthForm/EarlierMonthForm";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { ForecastComparison } from "../../components/ForecastComparison/ForecastComparison";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { OverTimeSection } from "../../components/OverTimeSection/OverTimeSection";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { useSaveEarlierMonth } from "../../data/earlierMonths";
import { isFeatureOn, useFeatures } from "../../data/features";
import { useCsvShare } from "../../data/invoicingExport";
import type { CsvShareDeps } from "../../data/invoicingExport";
import { useOutboxContext } from "../../data/OutboxProvider";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { MIN_CHART_MONTHS, monthEndsOf } from "../../features/accounts/accountsModel";
import type { NetWorthHistory as History } from "../../features/accounts/accountsModel";
import { CHART_TILE } from "../../features/accounts/accountTiles";
import { debtsSection, holdingsSection } from "../../features/accounts/holdingsChart";
import { useNetWorthHistory } from "../../features/accounts/useAccountsData";
import type {
  EarlierMonthInputs,
  NetWorthHistoryState,
} from "../../features/accounts/useAccountsData";
import { ShellContext } from "../../navigation/shell";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./NetWorthHistory.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface NetWorthHistoryProps {
  onSignOut: () => void;
  marketingOrigin: string;
  onOpenCheckIn: () => void;
  /** Opens the app's add form, with no accounts yet (E12 S8). */
  onAddAccount: () => void;
  /** Opens "Your year", offered while its area is open. */
  onOpenYourYear: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
  /** The spreadsheet's file and share sheet; the phone's own when left out (tests replace them). */
  csvShare?: CsvShareDeps;
}

/**
 * Net worth history (E12 S6, plan 9.9), as web's `SnapshotHistoryPage`: net worth with its
 * change between the last two recorded months beside it, the chart from three recorded months with its summary, every month,
 * and each account's change behind one control. "Add earlier months" records a past month in a sheet.
 */
export function NetWorthHistory({
  onSignOut,
  marketingOrigin,
  onOpenCheckIn,
  onAddAccount,
  onOpenYourYear,
  now = () => new Date(),
  csvShare,
}: NetWorthHistoryProps) {
  const { state, refresh } = useNetWorthHistory(now);
  const [adding, setAdding] = useState(false);
  if (state.status === "error" && state.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={state.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (state.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  return (
    <Screen edges={EDGES} column="wide" testID="net-worth-history" onRefresh={refresh}>
      {/* Web's page header: the line under the title, in every state. */}
      <Text color="secondary" testID="history-description">
        {HISTORY.description}
      </Text>
      <Body
        state={state}
        onAddEarlier={() => setAdding(true)}
        onOpenCheckIn={onOpenCheckIn}
        onAddAccount={onAddAccount}
        onOpenYourYear={onOpenYourYear}
        csvShare={csvShare}
      />
      {state.status === "ready" ? (
        <EarlierMonthSheet
          visible={adding}
          inputs={state.earlier}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </Screen>
  );
}

function useOfflineSaves() {
  const offline = useContext(ShellContext)?.offline ?? false;
  const keeps = useOutboxContext() !== null;
  return { savesLater: offline && keeps, blocked: offline && !keeps };
}

function EarlierMonthSheet({
  visible,
  inputs,
  onClose,
}: {
  visible: boolean;
  inputs: EarlierMonthInputs;
  onClose: () => void;
}) {
  const { system, chosen } = useMotionPreference();
  const { savesLater, blocked } = useOfflineSaves();
  const [saving, setSaving] = useState(false);
  const [savedForms, setSavedForms] = useState(0);
  const sheet = useRef<ScreenHandle>(null);
  const save = useSaveEarlierMonth();
  const onSaved = (clean: boolean) => {
    sheet.current?.scrollToTop();
    if (clean) {
      setSavedForms((count) => count + 1);
    }
  };
  return (
    <SheetModal
      visible={visible}
      form={savedForms}
      animationType={system || chosen ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : onClose}
    >
      {visible ? (
        <Screen testID="history-earlier-sheet" keyboardAware sheet ref={sheet}>
          <EarlierMonthForm
            inputs={inputs}
            offline={blocked}
            savesLater={savesLater}
            onSave={save}
            onSaving={setSaving}
            onSaved={onSaved}
            onCancel={onClose}
          />
        </Screen>
      ) : null}
    </SheetModal>
  );
}

function Body({
  state,
  onAddEarlier,
  onOpenCheckIn,
  onAddAccount,
  onOpenYourYear,
  csvShare,
}: {
  state: Exclude<NetWorthHistoryState, { status: "notSetUp" }>;
  onAddEarlier: () => void;
} & Pick<NetWorthHistoryProps, "onOpenCheckIn" | "onAddAccount" | "onOpenYourYear" | "csvShare">) {
  // Saved figures shown offline (E12 S7): adding an account writes, so no way in is offered.
  const offline = useContext(ShellContext)?.offline ?? false;
  const offersCheckIn = isFeatureOn(useFeatures({ enabled: !offline }), "checkIn");
  const skeleton = useDelayedLoading(state.status === "loading");
  if (state.status === "error") {
    return (
      <ErrorState
        heading={CHECK_IN.loadErrorHeading}
        body={
          state.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="history-error"
        retryTestID="history-retry"
        onRetry={state.retry}
      />
    );
  }
  if (state.status === "loading" || skeleton) {
    return skeleton ? (
      <HeroFigure
        label={HISTORY.heroLabel}
        value={null}
        loading
        loadingLabel={HISTORY.loading}
        testID="history-loading"
      />
    ) : null;
  }
  const { history } = state;
  if (history.recordedMonths === 0) {
    return (
      <EmptyState
        title={HISTORY.emptyTitle}
        description={
          history.hasAccounts
            ? offersCheckIn
              ? HISTORY.emptyWithAccounts
              : HISTORY.emptyNoCheckIn
            : HISTORY.emptyNoAccounts
        }
        actions={
          history.hasAccounts
            ? [
                ...(offersCheckIn
                  ? [
                      {
                        label: ACCOUNTS.startCheckIn,
                        onPress: onOpenCheckIn,
                        testID: "history-check-in",
                      },
                    ]
                  : []),
                {
                  label: HISTORY.addEarlierMonths,
                  onPress: onAddEarlier,
                  variant: "secondary",
                  testID: "history-add-earlier",
                },
              ]
            : offline
              ? []
              : [
                  {
                    label: ACCOUNTS.addAccount,
                    onPress: onAddAccount,
                    variant: "primary",
                    testID: "history-add-account",
                  },
                ]
        }
        testID="history-empty"
      />
    );
  }
  return (
    <Loaded
      history={history}
      onAddEarlier={onAddEarlier}
      onOpenCheckIn={onOpenCheckIn}
      onOpenYourYear={onOpenYourYear}
      csvShare={csvShare}
    />
  );
}

function Loaded({
  history,
  onAddEarlier,
  onOpenCheckIn,
  onOpenYourYear,
  csvShare,
}: { history: History; onAddEarlier: () => void } & Pick<
  NetWorthHistoryProps,
  "onOpenCheckIn" | "onOpenYourYear" | "csvShare"
>) {
  // Offered only when the flags were read and it is on: unknown never opens an unopened page.
  const offline = useContext(ShellContext)?.offline ?? false;
  const features = useFeatures({ enabled: !offline });
  const yourYear = features?.includes("yourYear") === true;
  const offersCheckIn = isFeatureOn(features, "checkIn");
  const theme = useTheme();
  const shareCsv = useCsvShare(csvShare);
  const [shareFailed, setShareFailed] = useState(false);
  // Made on the phone from the charted months and handed to the share sheet (web's download).
  const downloadSpreadsheet = async () => {
    setShareFailed(false);
    const outcome = await shareCsv(history.spreadsheet);
    if (outcome === "failed") {
      setShareFailed(true);
    }
  };
  const styles = useMemo(() => createStyles(theme), [theme]);
  const basisText = basisSentence(history.leftOut);
  const { comparison, latestRecorded, previousRecorded } = history;
  const changesMonths =
    latestRecorded && previousRecorded && history.accountChanges.length > 0
      ? { latest: latestRecorded.month, previous: previousRecorded.month }
      : null;
  const enoughForChart = history.recordedMonths >= MIN_CHART_MONTHS;
  const showHoldings = enoughForChart && history.holdings.groups.length > 0;
  const showDebts = enoughForChart && history.debts.groups.length > 0;
  const lastPoint = history.series.at(-1);
  const summary = enoughForChart
    ? historyChartSummary(
        history.firstMonth,
        history.change,
        history.earlierCarried,
        history.endCarried,
      )
    : latestRecorded
      ? recordedForSentence(latestRecorded.month, latestRecorded.netWorth)
      : "";
  // One primary button on the page (web's P7.4): under the title once the chart shows, otherwise
  // after the "chart appears after your third check-in" prompt.
  const checkIn = offersCheckIn ? (
    <Button
      label={history.checkedIn ? HISTORY.seeCheckIn : ACCOUNTS.startCheckIn}
      style={styles.action}
      testID="history-check-in"
      onPress={onOpenCheckIn}
    />
  ) : null;
  return (
    <>
      {enoughForChart ? checkIn : null}
      <HeroFigure
        label={HISTORY.heroLabel}
        value={lastPoint?.netWorth ?? null}
        changeBeside={comparison ? historyChange(comparison.netWorthChange) : null}
        caption={sentences(
          comparison
            ? `${changeMonths(comparison, history.currentMonth)}.`
            : HISTORY.noChangePrompt,
          basisText,
        )}
        working={lastPoint ? monthNetWorthWorking(lastPoint, history.leftOut) : null}
        captionWorking={comparison?.working}
        testID="history-hero"
      />
      {comparison && !history.checkedIn && offersCheckIn ? (
        <Button
          label={notRecordedPrompt(history.currentMonthName, history.currentMonthRecorded)}
          variant="link"
          accessibilityRole="link"
          testID="history-hero-check-in"
          onPress={onOpenCheckIn}
        />
      ) : null}
      {/* Web's chart section: the ChartLine tile, the title and its line on the rule. */}
      <SectionHeader
        title={HISTORY.chartTitle}
        description={HISTORY.chartDescription}
        tile={CHART_TILE}
        testID="history-chart-section"
      />
      {enoughForChart ? (
        <ChartFigure
          points={history.chart}
          ticks={history.chartTicks}
          title={HISTORY.chartTitle}
          summary={summary}
          ends={monthEndsOf(history.series)}
          drawOnce="net-worth-history"
          testID="history-chart"
        />
      ) : null}
      {summary ? (
        // With the chart drawn, its spoken name already carries the summary: read it once.
        <Text testID="history-chart-summary" {...(enoughForChart ? SAID_BY_CHART : {})}>
          {summary}
        </Text>
      ) : null}
      {enoughForChart ? null : (
        <Text color="secondary" testID="history-few-months">
          {fewMonthsPrompt(history.recordedMonths, offersCheckIn)}
        </Text>
      )}
      {enoughForChart ? null : checkIn}
      {/* Web's two links on one row under the chart: the months as a spreadsheet, and earlier
          months. They wrap where the words need it. */}
      <View style={styles.links}>
        <Button
          label={OVER_TIME.downloadSpreadsheet}
          variant="link"
          testID="history-download-csv"
          onPress={() => void downloadSpreadsheet()}
        />
        <Button
          label={HISTORY.addEarlierMonths}
          variant="link"
          disabled={!history.hasAccounts}
          testID="history-add-earlier"
          onPress={onAddEarlier}
        />
      </View>
      {shareFailed ? (
        <InlineAlert message={OVER_TIME.downloadFailed} testID="history-download-failed" />
      ) : null}
      {history.nextCheckIn && offersCheckIn ? (
        <Text textStyle="body.sm" color="secondary" tabular testID="history-next-check-in">
          {nextCheckInLine(history.nextCheckIn)}
        </Text>
      ) : null}
      <CollapsibleDrawer label={SHOW_DATA.show} openLabel={SHOW_DATA.hide} testID="history-data">
        <DataList
          rows={history.series.map((p) => ({
            id: p.month,
            label: formatMonth(p.month),
            figure: pounds(p.netWorth),
            note: p.allCarried ? HISTORY.carriedForward : HISTORY.recorded,
          }))}
          testID="history-months"
        />
      </CollapsibleDrawer>
      {/* Shown without a button, as on web (Marc, 22 December 2026). */}
      {showHoldings ? (
        <OverTimeSection
          {...holdingsSection(history.holdings, history.currentMonth)}
          testID="history-holdings"
        />
      ) : null}
      {/* Everything else sits in one quiet "Show details", as on web, so the page keeps its figure
          budget while it is closed (owner, 22 December 2026: it was a stack of three). */}
      {changesMonths || showDebts || enoughForChart ? (
        <CollapsibleDrawer
          label={HISTORY.showDetails}
          openLabel={HISTORY.hideDetails}
          testID="history-details"
        >
          <View style={styles.details}>
            {changesMonths ? (
              <DataList
                caption={changeByAccountCaption(changesMonths.previous, changesMonths.latest)}
                rows={history.accountChanges.map((c) => ({
                  id: c.accountId,
                  label: `${c.name}${c.isLiability ? HISTORY.owed : ""}`,
                  figure: formatSignedChange(c.effect),
                  spoken: spokenChange(c.effect),
                  // Web's latest-month column: the balance as saved, a debt as the amount owed.
                  detail: { label: formatMonth(changesMonths.latest), figure: pounds(c.current) },
                  note: c.carried ? HISTORY.carriedForward : historySourceLabel(c.currentSource),
                }))}
                testID="history-change-rows"
              />
            ) : null}
            {showDebts ? (
              <OverTimeSection
                {...debtsSection(history.debts, history.currentMonth)}
                testID="history-debts"
              />
            ) : null}
            {/* Recorded against the estimate from saved rates (web's E30 v2 V4): from three
              recorded months. */}
            {enoughForChart ? (
              <ForecastComparison input={history.forecastInput} testID="history-forecast-body" />
            ) : null}
          </View>
        </CollapsibleDrawer>
      ) : null}
      {yourYear ? (
        <Button
          label={YOUR_YEAR.link}
          variant="link"
          accessibilityRole="link"
          testID="history-your-year"
          onPress={onOpenYourYear}
        />
      ) : null}
    </>
  );
}

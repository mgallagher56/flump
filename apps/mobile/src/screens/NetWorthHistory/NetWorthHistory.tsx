import {
  ACCOUNTS,
  basisSentence,
  changeByAccountCaption,
  comparedMonthsText,
  fewMonthsPrompt,
  formatMonth,
  formatSignedChange,
  HISTORY,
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
import { FORECAST_COPY } from "@flump/copy/historyForecast";
import { OVER_TIME } from "@flump/copy/historyOverTime";
import { useContext, useMemo, useState } from "react";
import { Linking } from "react-native";
import { Button } from "../../components/Button/Button";
import { ChartFigure, SAID_BY_CHART } from "../../components/ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../components/DataList/DataList";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { ForecastComparison } from "../../components/ForecastComparison/ForecastComparison";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { OverTimeSection } from "../../components/OverTimeSection/OverTimeSection";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { useCsvShare } from "../../data/invoicingExport";
import type { CsvShareDeps } from "../../data/invoicingExport";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { MIN_CHART_MONTHS } from "../../features/accounts/accountsModel";
import type { NetWorthHistory as History } from "../../features/accounts/accountsModel";
import { CHART_TILE } from "../../features/accounts/accountTiles";
import { debtsSection, holdingsSection } from "../../features/accounts/holdingsChart";
import { useNetWorthHistory } from "../../features/accounts/useAccountsData";
import type { NetWorthHistoryState } from "../../features/accounts/useAccountsData";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./NetWorthHistory.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface NetWorthHistoryWebLinks {
  /** Web's history page, where earlier months are added until S8. */
  addEarlierMonths: WebLink;
}

export interface NetWorthHistoryProps {
  onSignOut: () => void;
  marketingOrigin: string;
  links: NetWorthHistoryWebLinks;
  onOpenCheckIn: () => void;
  /** Opens the app's add form, with no accounts yet (E12 S8). */
  onAddAccount: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
  /** The spreadsheet's file and share sheet; the phone's own when left out (tests replace them). */
  csvShare?: CsvShareDeps;
}

const open = (link: WebLink) => () => void Linking.openURL(link.url);
const website = (link: WebLink, words: string) => (link.exact ? words : OPEN_FLUMP_WEBSITE);

/**
 * Net worth history (E12 S6, plan 9.9), as web's `SnapshotHistoryPage`: the change between the
 * last two recorded months, the chart from three recorded months with its summary, every month,
 * and each account's change behind one control. Read only: nothing here edits a month.
 */
export function NetWorthHistory({
  onSignOut,
  marketingOrigin,
  links,
  onOpenCheckIn,
  onAddAccount,
  now = () => new Date(),
  csvShare,
}: NetWorthHistoryProps) {
  const { state, refresh } = useNetWorthHistory(now);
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
        links={links}
        onOpenCheckIn={onOpenCheckIn}
        onAddAccount={onAddAccount}
        csvShare={csvShare}
      />
    </Screen>
  );
}

function Body({
  state,
  links,
  onOpenCheckIn,
  onAddAccount,
  csvShare,
}: {
  state: Exclude<NetWorthHistoryState, { status: "notSetUp" }>;
} & Pick<NetWorthHistoryProps, "links" | "onOpenCheckIn" | "onAddAccount" | "csvShare">) {
  // Saved figures shown offline (E12 S7): adding writes, so no way in is offered.
  const offline = useContext(ShellContext)?.offline ?? false;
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
      <>
        <EmptyState
          title={HISTORY.emptyTitle}
          description={history.hasAccounts ? HISTORY.emptyWithAccounts : HISTORY.emptyNoAccounts}
          actions={
            history.hasAccounts
              ? [
                  {
                    label: ACCOUNTS.startCheckIn,
                    onPress: onOpenCheckIn,
                    testID: "history-check-in",
                  },
                  {
                    label: website(links.addEarlierMonths, HISTORY.addEarlierMonths),
                    accessibilityLabel: websiteButtonName(
                      links.addEarlierMonths,
                      HISTORY.addEarlierMonths,
                    ),
                    onPress: open(links.addEarlierMonths),
                    variant: "link",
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
        {history.hasAccounts ? <OnWebsite /> : null}
      </>
    );
  }
  return (
    <Loaded history={history} links={links} onOpenCheckIn={onOpenCheckIn} csvShare={csvShare} />
  );
}

/** What history leaves to the website for now, said whatever the build's configuration. */
function OnWebsite() {
  return (
    <Text textStyle="body.sm" color="secondary" testID="history-on-website">
      {HISTORY.onWebsite}
    </Text>
  );
}

function Loaded({
  history,
  links,
  onOpenCheckIn,
  csvShare,
}: { history: History } & Pick<NetWorthHistoryProps, "links" | "onOpenCheckIn" | "csvShare">) {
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
  const { wide } = usePageLayout();
  const { comparison, latestRecorded, previousRecorded } = history;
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
  const checkIn = (
    <Button
      label={history.checkedIn ? HISTORY.seeCheckIn : ACCOUNTS.startCheckIn}
      style={styles.action}
      testID="history-check-in"
      onPress={onOpenCheckIn}
    />
  );
  return (
    <>
      {enoughForChart ? checkIn : null}
      {comparison ? (
        <HeroFigure
          label={HISTORY.heroLabel}
          value={comparison.netWorthChange}
          signed
          caption={sentences(`${comparedMonthsText(comparison)}.`, basisText)}
          working={comparison.working}
          testID="history-hero"
        />
      ) : (
        <HeroFigure
          label={HISTORY.noChangeLabel}
          value={null}
          notSetLabel={HISTORY.noEarlierMonth}
          emptyPrompt={sentences(HISTORY.noChangePrompt, basisText)}
          testID="history-hero-empty"
        />
      )}
      {comparison && !history.checkedIn ? (
        <Button
          label={notRecordedPrompt(history.currentMonthName)}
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
          title={HISTORY.chartTitle}
          summary={summary}
          endLabel={lastPoint ? pounds(lastPoint.netWorth) : undefined}
          // On a wide page, taller as it widens (up to 200), as web's chart fills its column; under
          // 840 the phone's 120, as before.
          grow={wide}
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
          {fewMonthsPrompt(history.recordedMonths)}
        </Text>
      )}
      {enoughForChart ? null : checkIn}
      {/* Web's link on its own row under the chart: the months as a spreadsheet. */}
      <Button
        label={OVER_TIME.downloadSpreadsheet}
        variant="link"
        testID="history-download-csv"
        onPress={() => void downloadSpreadsheet()}
      />
      {shareFailed ? (
        <InlineAlert message={OVER_TIME.downloadFailed} testID="history-download-failed" />
      ) : null}
      <OnWebsite />
      <Button
        label={website(links.addEarlierMonths, HISTORY.addEarlierMonths)}
        accessibilityLabel={websiteButtonName(links.addEarlierMonths, HISTORY.addEarlierMonths)}
        variant="link"
        accessibilityRole="link"
        testID="history-add-earlier"
        onPress={open(links.addEarlierMonths)}
      />
      {history.nextCheckIn ? (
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
      {latestRecorded && previousRecorded && history.accountChanges.length > 0 ? (
        <CollapsibleDrawer
          label={HISTORY.showChanges}
          openLabel={HISTORY.hideChanges}
          testID="history-changes"
        >
          <DataList
            caption={changeByAccountCaption(previousRecorded.month, latestRecorded.month)}
            rows={history.accountChanges.map((c) => ({
              id: c.accountId,
              label: `${c.name}${c.isLiability ? HISTORY.owed : ""}`,
              figure: formatSignedChange(c.effect),
              spoken: spokenChange(c.effect),
              // Web's latest-month column: the balance as saved, a debt as the amount owed.
              detail: { label: formatMonth(latestRecorded.month), figure: pounds(c.current) },
              note: c.carried ? HISTORY.carriedForward : historySourceLabel(c.currentSource),
            }))}
            testID="history-change-rows"
          />
        </CollapsibleDrawer>
      ) : null}
      {/* Both over-time sections behind one quiet drawer, from three recorded months (web's
          "Show what you own and owe over time"), so the page keeps its figure budget. */}
      {showHoldings || showDebts ? (
        <CollapsibleDrawer
          label={OVER_TIME.show}
          openLabel={OVER_TIME.hide}
          testID="history-over-time"
        >
          {showHoldings ? (
            <OverTimeSection
              {...holdingsSection(history.holdings, history.currentMonth)}
              testID="history-holdings"
            />
          ) : null}
          {showDebts ? (
            <OverTimeSection
              {...debtsSection(history.debts, history.currentMonth)}
              testID="history-debts"
            />
          ) : null}
        </CollapsibleDrawer>
      ) : null}
      {/* Recorded against the estimate from saved rates (web's E30 v2 V4): from three recorded
          months, closed, so the page keeps its figure budget until it is opened. */}
      {enoughForChart ? (
        <CollapsibleDrawer
          label={FORECAST_COPY.show}
          openLabel={FORECAST_COPY.hide}
          testID="history-forecast"
        >
          <ForecastComparison input={history.forecastInput} testID="history-forecast-body" />
        </CollapsibleDrawer>
      ) : null}
    </>
  );
}

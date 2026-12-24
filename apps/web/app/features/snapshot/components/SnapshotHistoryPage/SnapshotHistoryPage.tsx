import {
  ACCOUNTS,
  basisSentence,
  changeMonths,
  fewMonthsPrompt,
  HISTORY,
  historyChange,
  historyChartSummary,
  nextCheckInSentence,
  notRecordedPrompt,
  recordedForSentence,
  sentences,
} from "@flump/copy/accounts";
import { OVER_TIME } from "@flump/copy/historyOverTime";
import { YOUR_YEAR } from "@flump/copy/yourYear";
import {
  isClosedAccount,
  formatSnapshotHistoryCsv,
  resolveNetWorthScope,
  selectDebtsOverTime,
  selectHoldingsOverTime,
  monthNetWorthWorking,
  selectRecordedMonthComparison,
  selectSeriesChange,
  snapshotCsvFileName,
} from "@flump/finance-engine";
import type { CheckInAccountInput, NetWorthBasis } from "@flump/finance-engine";
import { ChartLine, WalletCards } from "@flump/icons/web";
import {
  Button,
  CollapsibleDrawer,
  EmptyState,
  HeroFigure,
  PageBody,
  PageHeader,
  PageSection,
  PendingReveal,
  Skeleton,
} from "@repo/ui";
import { Suspense, lazy, useMemo, useState } from "react";
import type { FC, MouseEvent } from "react";
import { Link } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { HouseholdHistoryView } from "~/features/household/components/HouseholdHistoryView/HouseholdHistoryView";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import type { HouseholdPageViewData, HouseholdViewMode } from "~/features/household/household";
import { downloadCsv } from "~/utils/downloadCsv";
import { CHECK_IN_ROUTE } from "../../checkInDue";
import {
  buildSnapshotHistory,
  londonDateIn,
  nextCheckInDate,
  toChartPoints,
} from "../../snapshotModel";
import type { AccountDetailInput, MonthKey } from "../../snapshotModel";
import type { SaveSnapshot } from "../../useSaveSnapshot";
import { CheckInSheet, firstShownElement } from "../CheckInSheet/CheckInSheet";
import type { CheckInMode } from "../CheckInSheet/CheckInSheet";
import { MonthlyChangeTable } from "../MonthlyChangeTable/MonthlyChangeTable";
import {
  MIN_CHART_MONTHS,
  NetWorthHistoryChart,
} from "../NetWorthHistoryChart/NetWorthHistoryChart";
import {
  detailsBody,
  detailsStack,
  heroPromptLink,
  holdingsPlaceholder,
  linksRow,
  sectionStack,
} from "./SnapshotHistoryPage.styles";

/**
 * The chart summary (P10.1, at most 2 figures): the change from the first point to the last, then
 * one clause each for earlier months with no check-in and an open dot at the end.
 */
export const chartSummary = (
  series: ReadonlyArray<{ month: MonthKey; netWorth: number; allCarried: boolean }>,
  currentMonth: MonthKey,
): string => {
  const end = series.at(-1);
  const endCarried = end?.month === currentMonth && end.allCarried;
  return historyChartSummary(
    series[0]?.month ?? null,
    selectSeriesChange(series.map((p) => ({ value: p.netWorth }))),
    series.slice(0, endCarried ? -1 : undefined).some((p) => p.allCarried),
    endCarried,
  );
};

/** Opened from "?checkIn=1", the check-in returns focus to the page's check-in button. */
const RETURN_FOCUS_TO = firstShownElement(["snapshot-open-check-in"]);
/**
 * The back-fill returns focus to "Add earlier months" when its opener is gone (a save that brings
 * the third month swaps the prompt for the chart). Falling back to the check-in button, which then
 * sits in the header, scrolled the page to the top.
 */
const BACKFILL_RETURN_FOCUS_TO = firstShownElement(["snapshot-open-backfill"]);

export interface SnapshotHistoryPageProps {
  /**
   * With each account's saved rate and monthly amount, for the estimate (E30 v2 V4). Closed ones
   * too, for the months before they closed.
   */
  accounts: ReadonlyArray<CheckInAccountInput>;
  accountDetails: ReadonlyArray<AccountDetailInput>;
  /** The current Europe/London month. */
  currentMonth: MonthKey;
  onSave: SaveSnapshot;
  /** The user's net worth choices (saved on their profile): every month is computed under them. */
  basis: NetWorthBasis;
  /** Opens the check-in on arrival (the dashboard's "Monthly check-in" link). */
  initialSheet?: CheckInMode | null;
  /** The saved check-in day (1 to 31), or null when none is chosen (the 1st). */
  checkInDay?: number | null;
  /** Today in Europe/London, "YYYY-MM-DD"; defaults to the clock within `currentMonth`. */
  today?: string;
  /**
   * The newest month with a completed check-in (`snapshot_checkins`, CH-3), null when there has
   * been none, undefined when it could not be read. Only a completed check-in counts as this
   * month done: a balance saved some other way does not.
   */
  lastCheckInMonth?: MonthKey | null;
  /**
   * Household view for the Me / Household switch (E34 C4). Null or omitted hides the switch.
   */
  householdView?: HouseholdPageViewData | null;
  /** Offers the link to "Your year" (its rollout switch is on). */
  yourYear?: boolean;
  /** Offers the monthly check-in (its rollout switch is on). Earlier months can be added either way. */
  checkInOpen?: boolean;
}

/* The over-time sections load after the page, keeping its first load inside its weight budget
   (W1 G11); debts not until their drawer is first opened. */
const HoldingsOverTimeSection = lazy(async () => {
  const module = await import("../HoldingsOverTimeSection/HoldingsOverTimeSection");
  return { default: module.HoldingsOverTimeSection };
});
const DebtsOverTimeSection = lazy(async () => {
  const module = await import("../DebtsOverTimeSection/DebtsOverTimeSection");
  return { default: module.DebtsOverTimeSection };
});

/* Loaded when its drawer is first opened, so the page's first load stays inside its weight
   budget (W1 G11): the comparison and its engine code are not needed until then. */
const ForecastComparison = lazy(async () => {
  const module = await import("../ForecastComparison/ForecastComparison");
  return { default: module.ForecastComparison };
});

/** A phone draws at most three charts, one under another: how many to hold space for. */
const placeholderCharts = (groups: number): 1 | 2 | 3 => (groups <= 1 ? 1 : groups === 2 ? 2 : 3);

/** The page's words: the shared ones, with web's own where they differ. */
const HISTORY_COPY = {
  ...HISTORY,
  addEarlierMonths: HISTORY.webAddEarlierMonths,
  startCheckIn: ACCOUNTS.startCheckIn,
  downloadSpreadsheet: OVER_TIME.downloadSpreadsheet,
} as const;

/**
 * Net worth history (E30, E16 PR 5). Saved data only: every figure comes from recorded monthly
 * balances, and the only writes are the check-in and back-fill saves. First view (P13): the h1, net
 * worth as the hero with its change since the previous recorded month beside it, then the chart with its summary and the end
 * point labelled with net worth. With fewer than 3 recorded months there is no chart (P10.6): the
 * summary, one prompt and the check-in button show instead.
 */
export const SnapshotHistoryPage: FC<SnapshotHistoryPageProps> = ({
  accounts,
  accountDetails,
  currentMonth,
  onSave,
  basis,
  initialSheet = null,
  checkInDay = null,
  today,
  lastCheckInMonth,
  householdView = null,
  yourYear = false,
  checkInOpen = true,
}) => {
  const [sheet, setSheet] = useState<CheckInMode | null>(
    initialSheet === "checkIn" && !checkInOpen ? null : initialSheet,
  );
  const [chosenView, setViewMode] = useState<HouseholdViewMode>("me");
  // The switch goes with the household, so a reload without it puts the whole page back on Me.
  const viewMode: HouseholdViewMode = householdView ? chosenView : "me";
  // Only a finished check-in takes the prompt away (CH-3). Unknown shows it too.
  const checkedIn = !!lastCheckInMonth && lastCheckInMonth >= currentMonth;
  const history = useMemo(
    () => buildSnapshotHistory(accounts, accountDetails, currentMonth, basis, checkedIn),
    [accounts, accountDetails, currentMonth, basis, checkedIn],
  );
  // History is recomputed under today's choices, scoped by today's accounts (net worth choices).
  const leftOut = useMemo(() => resolveNetWorthScope(accounts, basis).leftOut, [accounts, basis]);
  const basisText = useMemo(() => basisSentence(leftOut), [leftOut]);
  // Something to check in: an open account.
  const hasAccounts = accounts.some((a) => !isClosedAccount(a));
  const { stage, series, recordedMonths } = history;
  const latest = history.latestRecorded;
  const previous = history.previousRecorded;
  // The change beside net worth compares the last two recorded months only (owner ruling 4): a carried month is
  // never one side of the change. The engine picks the months; this page only words them.
  const {
    comparison,
    currentMonth: current,
    currentMonthRecorded,
  } = useMemo(
    () => selectRecordedMonthComparison(series, currentMonth, leftOut),
    [series, currentMonth, leftOut],
  );
  const end = series.at(-1);
  const enoughForChart = recordedMonths >= MIN_CHART_MONTHS;
  // Where the money is held and what is owed, month by month (E30 v2): the same series as the
  // chart, so every month adds up to its net worth. Offered with the chart, from 3 recorded
  // months: what is owned under it, what is owed behind "Show details".
  const holdings = useMemo(
    () => selectHoldingsOverTime(series, accounts, leftOut),
    [series, accounts, leftOut],
  );
  const debts = useMemo(
    () => selectDebtsOverTime(series, accounts, leftOut),
    [series, accounts, leftOut],
  );
  const showHoldings = enoughForChart && holdings.groups.length > 0;
  const showDebts = enoughForChart && debts.groups.length > 0;
  // A real link before hydration (#701: "?checkIn=1" opens the check-in on arrival); once
  // hydrated it opens the sheet in place, as "Start monthly check-in" does.
  const openCheckIn = (e: MouseEvent) => {
    // A modified click (new tab or window) follows the link as usual.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    setSheet("checkIn");
  };
  // The spreadsheet is made here from the series the chart draws, and saved on the device only.
  const downloadSpreadsheet = () => {
    downloadCsv(
      snapshotCsvFileName(today ?? londonDateIn(currentMonth)),
      formatSnapshotHistoryCsv(series, accounts, currentMonth),
    );
  };
  // The hero's one quiet notice: neutral, in the hero's own ink, never a warning.
  const heroSubline = comparison ? (
    <>
      {changeMonths(comparison, currentMonth)}.
      {checkedIn || !checkInOpen ? null : (
        <>
          {" "}
          <Link
            className={heroPromptLink()}
            data-testid="snapshot-hero-check-in"
            id="snapshot-hero-check-in"
            onClick={openCheckIn}
            to={CHECK_IN_ROUTE}
          >
            {notRecordedPrompt(current.name, currentMonthRecorded)}
          </Link>
          .
        </>
      )}
      {basisText ? ` ${basisText}` : null}
    </>
  ) : null;

  const checkInButton = checkInOpen ? (
    <Button
      disabled={!hasAccounts}
      id="snapshot-open-check-in"
      data-testid="snapshot-open-check-in"
      onClick={() => setSheet("checkIn")}
      type="button"
    >
      {checkedIn ? HISTORY_COPY.seeCheckIn : HISTORY_COPY.startCheckIn}
    </Button>
  ) : undefined;
  const addEarlierButton = (
    <Button
      onClick={() => setSheet("backfill")}
      type="button"
      variant={checkInOpen ? "secondary" : "primary"}
    >
      {HISTORY_COPY.addEarlierMonths}
    </Button>
  );

  // One primary button on the page (P7.4): in the header once the chart shows, otherwise beside the
  // "chart appears after your third check-in" prompt. At 375 the header holds this one action only.
  const headerActions = stage !== "none" && enoughForChart ? checkInButton : undefined;

  // At most 2 figures (P10.1). The end point's net worth is the hero's.
  const summary = enoughForChart
    ? chartSummary(series, currentMonth)
    : latest
      ? recordedForSentence(latest.month, latest.netWorth)
      : "";

  // The change by account sits in the page's one quiet drawer. The month-by-month view is the chart's
  // "Show data" table, so it is not repeated here.
  const changes =
    latest && previous && history.accountChanges.length > 0 ? (
      <MonthlyChangeTable
        month={latest.month}
        previousMonth={previous.month}
        rows={history.accountChanges}
      />
    ) : null;

  return (
    <PageBody data-testid="snapshot-history" id="snapshot-history">
      {/* Opened from Home, Accounts and an import; it sits under Accounts (/app/accounts/history). */}
      <BackLink to="/app/accounts">Back to accounts</BackLink>
      <PageHeader
        actions={viewMode === "me" ? headerActions : undefined}
        description={HISTORY_COPY.description}
        title={HISTORY_COPY.title}
      />

      {householdView ? <HouseholdViewSwitch value={viewMode} onChange={setViewMode} /> : null}

      {householdView && viewMode === "household" ? (
        <HouseholdHistoryView data={householdView} />
      ) : stage === "none" ? (
        <EmptyState
          action={
            hasAccounts ? (
              checkInOpen ? (
                <Button
                  id="snapshot-open-check-in"
                  onClick={() => setSheet("checkIn")}
                  type="button"
                >
                  Start monthly check-in
                </Button>
              ) : (
                addEarlierButton
              )
            ) : (
              <Button asChild>
                <Link to="/app/accounts">Add an account</Link>
              </Button>
            )
          }
          description={
            hasAccounts
              ? checkInOpen
                ? HISTORY_COPY.emptyWithAccounts
                : HISTORY_COPY.emptyNoCheckIn
              : HISTORY_COPY.emptyNoAccounts
          }
          id="snapshot-empty"
          secondaryAction={hasAccounts && checkInOpen ? addEarlierButton : undefined}
          title={HISTORY_COPY.emptyTitle}
        />
      ) : (
        <>
          <HeroFigure
            changeBeside={comparison ? historyChange(comparison.netWorthChange) : undefined}
            label={HISTORY_COPY.heroLabel}
            subline={heroSubline ?? sentences(HISTORY_COPY.noChangePrompt, basisText)}
            value={end?.netWorth}
            valueFormat={{ fractionDigits: 0 }}
            changeWorking={comparison?.working}
            changeWorkingId="net-worth-change-working"
            workingId="net-worth-history-working"
            working={end ? monthNetWorthWorking(end, leftOut) : undefined}
          />

          <PageSection
            className={sectionStack()}
            description={HISTORY_COPY.chartDescription}
            icon={ChartLine}
            id="snapshot-chart"
            title={HISTORY_COPY.chartTitle}
            tone="neutral"
          >
            <NetWorthHistoryChart
              endAmount={false}
              // Before the chart shows, the one primary button leads the row (P7.4).
              dataActions={enoughForChart ? undefined : checkInButton}
              dataNote={
                // Before then the hero says it is not done yet, which a date would contradict.
                checkedIn && checkInOpen
                  ? nextCheckInSentence(
                      nextCheckInDate({
                        today: today ?? londonDateIn(currentMonth),
                        checkInDay,
                        lastRecordedMonth: currentMonth,
                      }),
                    )
                  : undefined
              }
              notEnoughDataText={fewMonthsPrompt(recordedMonths, checkInOpen)}
              points={toChartPoints(series)}
              recordedMonths={recordedMonths}
              summary={summary}
            />
            {/* Both links on one row of their own: beside the "Show data" trigger they crowded it at
                375 px (axe target-size). */}
            <div className={linksRow()}>
              <Button
                data-testid="snapshot-download-csv"
                id="snapshot-download-csv"
                onClick={downloadSpreadsheet}
                size="sm"
                type="button"
                variant="link"
              >
                {HISTORY_COPY.downloadSpreadsheet}
              </Button>
              <Button
                data-testid="snapshot-open-backfill"
                disabled={!hasAccounts}
                id="snapshot-open-backfill"
                onClick={() => setSheet("backfill")}
                size="sm"
                type="button"
                variant="link"
              >
                {HISTORY_COPY.addEarlierMonths}
              </Button>
            </div>
          </PageSection>

          {/* Shown without a button (Marc, 22 December 2026). Its code loads after the page, inside the
              page's weight budget (W1 G11). */}
          {showHoldings ? (
            <Suspense
              fallback={
                <PendingReveal
                  pending
                  id="snapshot-holdings-loading"
                  fallback={
                    <Skeleton
                      className={holdingsPlaceholder({
                        charts: placeholderCharts(holdings.groups.length),
                      })}
                      shape="block"
                    />
                  }
                >
                  {null}
                </PendingReveal>
              }
            >
              <HoldingsOverTimeSection currentMonth={currentMonth} holdings={holdings} />
            </Suspense>
          ) : null}

          {/* Everything else sits behind one quiet "Show details" (owner, 22 December 2026: it was a
              stack of three), so the page keeps to its figure budget of 6 while it is closed (P1.3).
              The charts load when it opens. */}
          {changes || showDebts || enoughForChart ? (
            <CollapsibleDrawer
              className={detailsBody()}
              title={HISTORY_COPY.showDetails}
              variant="quiet"
            >
              <div className={detailsStack()}>
                {changes ? (
                  <PageSection
                    icon={WalletCards}
                    id="snapshot-changes"
                    title={HISTORY_COPY.changesTitle}
                    tone="neutral"
                  >
                    {changes}
                  </PageSection>
                ) : null}
                <Suspense fallback={null}>
                  {showDebts ? (
                    <DebtsOverTimeSection currentMonth={currentMonth} debts={debts} />
                  ) : null}
                </Suspense>
                <Suspense fallback={null}>
                  {/* Recorded against the estimate from saved rates (E30 v2 V4): from 3 recorded
                      months. */}
                  {enoughForChart ? (
                    <ForecastComparison
                      accountDetails={accountDetails}
                      accounts={accounts}
                      basis={basis}
                      checkedIn={checkedIn}
                      currentMonth={currentMonth}
                      leftOut={leftOut}
                    />
                  ) : null}
                </Suspense>
              </div>
            </CollapsibleDrawer>
          ) : null}

          {/* One calendar year at a time, on the same months: its own page, never a second copy
              of this one's charts here. */}
          {yourYear ? (
            <div className={linksRow()}>
              <Button asChild size="sm" variant="link">
                <Link id="snapshot-your-year" to="/app/accounts/your-year">
                  {YOUR_YEAR.link}
                </Link>
              </Button>
            </div>
          ) : null}
        </>
      )}

      {sheet ? (
        <CheckInSheet
          accountDetails={accountDetails}
          accounts={accounts}
          basis={basis}
          checkedIn={checkedIn}
          currentMonth={currentMonth}
          key={sheet}
          mode={sheet}
          onOpenChange={(open) => {
            if (!open) {
              setSheet(null);
            }
          }}
          onSave={onSave}
          open
          returnFocusTo={sheet === "backfill" ? BACKFILL_RETURN_FOCUS_TO : RETURN_FOCUS_TO}
        />
      ) : null}
    </PageBody>
  );
};

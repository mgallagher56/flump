import { FORECAST_COPY } from "@flump/copy/historyForecast";
import {
  formatSnapshotHistoryCsv,
  resolveNetWorthScope,
  selectDebtsOverTime,
  selectHoldingsOverTime,
  selectRecordedMonthComparison,
  snapshotCsvFileName,
} from "@flump/finance-engine";
import type {
  CheckInAccountInput,
  NetWorthBasis,
  NetWorthLeftOut,
  RecordedMonthComparison,
} from "@flump/finance-engine";
import { ChartLine } from "@flump/icons/web";
import {
  Button,
  CollapsibleDrawer,
  EmptyState,
  HeroFigure,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import { Suspense, lazy, useMemo, useState } from "react";
import type { FC, MouseEvent } from "react";
import { Link } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import {
  HOME_VALUE_MISSING_TEXT,
  leftOutSentence,
} from "~/features/accounts/components/NetWorthBasisLine/NetWorthBasisLine";
import { HouseholdHistoryView } from "~/features/household/components/HouseholdHistoryView/HouseholdHistoryView";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import type { HouseholdPageViewData, HouseholdViewMode } from "~/features/household/household";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { downloadCsv } from "~/utils/downloadCsv";
import { CHECK_IN_ROUTE } from "../../checkInDue";
import {
  buildSnapshotHistory,
  changeSinceSentence,
  formatMonth,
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
  changesBody,
  overTimeBody,
  overTimeStack,
  downloadRow,
  flushLink,
  heroPromptLink,
  sectionStack,
} from "./SnapshotHistoryPage.styles";

/** Opened from "?checkIn=1", the check-in returns focus to the page's check-in button. */
const RETURN_FOCUS_TO = firstShownElement(["snapshot-open-check-in"]);
/**
 * The back-fill returns focus to "Add earlier months" when its opener is gone (a save that brings
 * the third month swaps the prompt for the chart). Falling back to the check-in button, which then
 * sits in the header, scrolled the page to the top.
 */
const BACKFILL_RETURN_FOCUS_TO = firstShownElement(["snapshot-open-backfill"]);

export interface SnapshotHistoryPageProps {
  /** With each account's saved rate and monthly amount, for the estimate (E30 v2 V4). */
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
}

/* The over-time sections too: their drawer starts closed, so their tables load when it is first
   opened, keeping the page's first load inside its weight budget (W1 G11). */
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

/** The page's fixed words, also pinned by the mobile app's copy parity test (E12 S6). */
export const HISTORY_COPY = {
  title: "Net worth history",
  description: "Your net worth, recorded once a month.",
  heroLabel: "Net worth change",
  noChangeLabel: "Monthly change",
  noChangePrompt: "The change shows once you have two months recorded.",
  noEarlierMonth: "No earlier month",
  chartTitle: "Net worth over time",
  chartDescription: "Your net worth each month, from your recorded balances.",
  emptyTitle: "No monthly balances yet",
  emptyWithAccounts:
    "Record this month's balances to start your history. You can add earlier months too.",
  emptyNoAccounts:
    "Add your accounts first. Their balances then become your first month of history.",
  addEarlierMonths: "Add earlier months",
  showChanges: "Show changes by account",
  showOverTime: "Show what you own and owe over time",
  showForecast: FORECAST_COPY.show,
  startCheckIn: "Start monthly check-in",
  seeCheckIn: "See this month's check-in",
  downloadSpreadsheet: "Download spreadsheet",
} as const;

/** The summary below three recorded months: "Net worth recorded for October 2026: £800." */
export const recordedForSentence = (monthName: string, netWorthText: string): string =>
  `Net worth recorded for ${monthName}: ${netWorthText}.`;

const MONTH_WORDS = ["no months", "one month", "two months"] as const;

/** "You have one month of history. The chart appears after your third check-in." (P10.6) */
export const fewMonthsPrompt = (recordedMonths: number): string =>
  `You have ${MONTH_WORDS[recordedMonths] ?? `${recordedMonths} months`} of history. The chart appears after your third check-in.`;

/**
 * The months the hero compares (owner ruling 4): "September to October 2026", or "December 2025 to
 * January 2026" across a year. Both are recorded months; carried months between them are skipped.
 */
export const comparedMonthsText = (comparison: RecordedMonthComparison): string => {
  const { previousMonth: from, month: to } = comparison;
  return from.year === to.year
    ? `${from.name} to ${to.name} ${to.year}`
    : `${from.name} ${from.year} to ${to.name} ${to.year}`;
};

/**
 * The hero's quiet prompt while this month's check-in is not done: "November check-in not done
 * yet". It reads finished check-ins (system audit slice 4), so it says check-in, not recorded: a
 * new account or an edit records this month's balance without finishing the check-in.
 */
export const notRecordedPrompt = (currentMonthName: string): string =>
  `${currentMonthName} check-in not done yet`;

/**
 * What net worth leaves out, as one sentence for the hero's subline, so no line sits between the
 * hero and the chart: NetWorthBasisLine's wording without its link ("Change what counts" stays on
 * the Accounts page). A missing home value takes the place of the leave-out sentence, as there.
 */
export const basisSentence = (leftOut: ReadonlyArray<NetWorthLeftOut>): string =>
  leftOut.includes("homeValueMissing") ? HOME_VALUE_MISSING_TEXT : leftOutSentence(leftOut);

/**
 * Joins sentences with one space, skipping empty ones. A part followed by another gets a full stop
 * when it has none ("Up £100 since July 2026" then "Months with no check-in show as a dashed line.").
 */
export const sentences = (...parts: ReadonlyArray<string>): string => {
  const kept = parts.filter(Boolean);
  return kept
    .map((p, i) => (i < kept.length - 1 && !(p.endsWith(".") || p.endsWith("?")) ? `${p}.` : p))
    .join(" ");
};

/**
 * The chart summary (P10.1, at most 2 figures): the takeaway, the change from the first point to
 * the last ("Up £15,000 since May 2026."), worded the same up or down. When this month has no
 * check-in, one clause says the dashed end is its saved balances; earlier months with no check-in
 * are named once. The end figure is the chart's direct label.
 */
export const chartSummary = (
  series: ReadonlyArray<{ month: MonthKey; netWorth: number; allCarried: boolean }>,
  currentMonth: MonthKey,
  format: (value: number) => string,
): string => {
  const takeaway = changeSinceSentence(
    series.map((p) => ({ month: p.month, value: p.netWorth })),
    format,
  );
  const end = series.at(-1);
  const endCarried = end?.month === currentMonth && end.allCarried;
  const earlierCarried = series.slice(0, endCarried ? -1 : undefined).some((p) => p.allCarried);
  return sentences(
    takeaway,
    earlierCarried ? "Months with no check-in show as a dashed line." : "",
    endCarried ? "The dashed end is this month's saved balances, not yet recorded." : "",
  );
};

/**
 * Net worth history (E30, E16 PR 5). Saved data only: every figure comes from recorded monthly
 * balances, and the only writes are the check-in and back-fill saves. First view (P13): the h1, the
 * change since the previous recorded month as the hero, then the chart with its summary and the end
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
}) => {
  const { formatCurrency } = useFormatCurrency();
  const [sheet, setSheet] = useState<CheckInMode | null>(initialSheet);
  const [viewMode, setViewMode] = useState<HouseholdViewMode>("me");
  const history = useMemo(
    () => buildSnapshotHistory(accounts, accountDetails, currentMonth, basis),
    [accounts, accountDetails, currentMonth, basis],
  );
  // History is recomputed under today's choices, scoped by today's accounts (net worth choices).
  const leftOut = useMemo(() => resolveNetWorthScope(accounts, basis).leftOut, [accounts, basis]);
  const basisText = useMemo(() => basisSentence(leftOut), [leftOut]);
  const hasAccounts = accounts.length > 0;
  const { stage, series, recordedMonths } = history;
  const latest = history.latestRecorded;
  const previous = history.previousRecorded;
  // The hero compares the last two recorded months only (owner ruling 4): a carried month is
  // never one side of the change. The engine picks the months; this page only words them.
  const { comparison, currentMonth: current } = useMemo(
    () => selectRecordedMonthComparison(series, currentMonth, leftOut),
    [series, currentMonth, leftOut],
  );
  const enoughForChart = recordedMonths >= MIN_CHART_MONTHS;
  // Where the money is held and what is owed, month by month (E30 v2): the same series as the
  // chart, so every month adds up to its net worth. Offered with the chart, from 3 recorded months,
  // behind "Show what you own and owe over time".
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
  // This month counts as done only once its check-in is completed (CH-3): one balance saved on
  // its own, or an account added this month, leaves the prompt in place. Unknown shows it too.
  const currentMonthRecorded = !!lastCheckInMonth && lastCheckInMonth >= currentMonth;
  // The next check-in date shows only once this month's check-in is done; before that the hero
  // says it is not done yet, and a December date beside it would contradict it.
  const thisMonthRecorded = currentMonthRecorded;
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
      {comparedMonthsText(comparison)}.
      {currentMonthRecorded ? null : (
        <>
          {" "}
          <Link
            className={heroPromptLink()}
            data-testid="snapshot-hero-check-in"
            id="snapshot-hero-check-in"
            onClick={openCheckIn}
            to={CHECK_IN_ROUTE}
          >
            {notRecordedPrompt(current.name)}
          </Link>
          .
        </>
      )}
      {basisText ? ` ${basisText}` : null}
    </>
  ) : null;

  const checkInButton = (
    <Button
      disabled={!hasAccounts}
      id="snapshot-open-check-in"
      data-testid="snapshot-open-check-in"
      onClick={() => setSheet("checkIn")}
      type="button"
    >
      {currentMonthRecorded ? HISTORY_COPY.seeCheckIn : HISTORY_COPY.startCheckIn}
    </Button>
  );

  // One primary button on the page (P7.4): in the header once the chart shows, otherwise beside the
  // "chart appears after your third check-in" prompt. At 375 the header holds this one action only.
  const headerActions = stage !== "none" && enoughForChart ? checkInButton : undefined;

  // At most 2 figures (P10.1). The end point's net worth is the chart's direct label.
  const summary = enoughForChart
    ? chartSummary(series, currentMonth, (v) => formatCurrency(v, { maximumFractionDigits: 0 }))
    : latest
      ? recordedForSentence(formatMonth(latest.month), formatCurrency(latest.netWorth))
      : "";

  // The change by account sits behind one quiet drawer. The month-by-month view is the chart's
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
              <Button id="snapshot-open-check-in" onClick={() => setSheet("checkIn")} type="button">
                Start monthly check-in
              </Button>
            ) : (
              <Button asChild>
                <Link to="/app/accounts">Add an account</Link>
              </Button>
            )
          }
          description={hasAccounts ? HISTORY_COPY.emptyWithAccounts : HISTORY_COPY.emptyNoAccounts}
          id="snapshot-empty"
          secondaryAction={
            hasAccounts ? (
              <Button onClick={() => setSheet("backfill")} type="button" variant="secondary">
                Add earlier months
              </Button>
            ) : undefined
          }
          title={HISTORY_COPY.emptyTitle}
        />
      ) : (
        <>
          {comparison ? (
            <HeroFigure
              label={HISTORY_COPY.heroLabel}
              subline={heroSubline}
              value={comparison.netWorthChange}
              valueFormat={{ fractionDigits: 0, signDisplay: "always" }}
              working={comparison.working}
              workingId="net-worth-change-working"
            />
          ) : (
            <HeroFigure
              emptyPrompt={sentences(HISTORY_COPY.noChangePrompt, basisText)}
              label={HISTORY_COPY.noChangeLabel}
              notSetLabel={HISTORY_COPY.noEarlierMonth}
            />
          )}

          <PageSection
            className={sectionStack()}
            description={HISTORY_COPY.chartDescription}
            icon={ChartLine}
            id="snapshot-chart"
            title={HISTORY_COPY.chartTitle}
            tone="neutral"
          >
            <NetWorthHistoryChart
              dataActions={
                <>
                  {/* Before the chart shows, the one primary button leads the row (P7.4). */}
                  {enoughForChart ? null : checkInButton}
                  <Button
                    className={flushLink()}
                    data-testid="snapshot-open-backfill"
                    disabled={!hasAccounts}
                    id="snapshot-open-backfill"
                    onClick={() => setSheet("backfill")}
                    size="sm"
                    type="button"
                    variant="link"
                  >
                    Add earlier months
                  </Button>
                </>
              }
              dataNote={
                thisMonthRecorded
                  ? `Next check-in: ${nextCheckInDate({
                      today: today ?? londonDateIn(currentMonth),
                      checkInDay,
                      lastRecordedMonth: currentMonth,
                    })}`
                  : undefined
              }
              notEnoughDataText={fewMonthsPrompt(recordedMonths)}
              points={toChartPoints(series)}
              recordedMonths={recordedMonths}
              summary={summary}
            />
            {/* Its own row under the chart: beside "Add earlier months" it crowded the "Show data"
                trigger at 375 px (axe target-size). */}
            <div className={downloadRow()}>
              <Button
                className={flushLink()}
                data-testid="snapshot-download-csv"
                id="snapshot-download-csv"
                onClick={downloadSpreadsheet}
                size="sm"
                type="button"
                variant="link"
              >
                {HISTORY_COPY.downloadSpreadsheet}
              </Button>
            </div>
          </PageSection>

          {changes ? (
            <CollapsibleDrawer
              className={changesBody()}
              title={HISTORY_COPY.showChanges}
              variant="quiet"
            >
              {changes}
            </CollapsibleDrawer>
          ) : null}

          {/* Both over-time sections sit behind one quiet drawer (progressive disclosure), so the
              page keeps to its figure budget of 6 with the drawers closed (P1.3). */}
          {showHoldings || showDebts ? (
            <CollapsibleDrawer
              className={overTimeBody()}
              title={HISTORY_COPY.showOverTime}
              variant="quiet"
            >
              <Suspense fallback={null}>
                <div className={overTimeStack()}>
                  {showHoldings ? (
                    <HoldingsOverTimeSection currentMonth={currentMonth} holdings={holdings} />
                  ) : null}
                  {showDebts ? (
                    <DebtsOverTimeSection currentMonth={currentMonth} debts={debts} />
                  ) : null}
                </div>
              </Suspense>
            </CollapsibleDrawer>
          ) : null}

          {/* Recorded against the estimate from saved rates (E30 v2 V4): from 3 recorded months,
              closed, so the page keeps its number budget until it is opened. */}
          {enoughForChart ? (
            <CollapsibleDrawer
              className={changesBody()}
              title={HISTORY_COPY.showForecast}
              variant="quiet"
            >
              <Suspense fallback={null}>
                <ForecastComparison
                  accountDetails={accountDetails}
                  accounts={accounts}
                  basis={basis}
                  currentMonth={currentMonth}
                  leftOut={leftOut}
                />
              </Suspense>
            </CollapsibleDrawer>
          ) : null}
        </>
      )}

      {sheet ? (
        <CheckInSheet
          accountDetails={accountDetails}
          accounts={accounts}
          basis={basis}
          checkedIn={currentMonthRecorded}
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

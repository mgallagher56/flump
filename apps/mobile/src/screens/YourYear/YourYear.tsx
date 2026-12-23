import { shownYourYearParts } from "@flump/api-contract";
import type { YourYearPart } from "@flump/api-contract";
import {
  basisSentence,
  changeByAccountCaption,
  formatMonth,
  formatSignedChange,
  HISTORY,
  pounds,
  SHOW_DATA,
  spokenChange,
  sentences,
} from "@flump/copy/accounts";
import {
  YOUR_YEAR,
  yearChangeLabel,
  yearChartSummary,
  yearComparedLine,
  yearName,
  yearsSummary,
} from "@flump/copy/yourYear";
import { useState } from "react";
import { ChartFigure, SAID_BY_CHART } from "../../components/ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../components/DataList/DataList";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { OverTimeSection } from "../../components/OverTimeSection/OverTimeSection";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SelectField } from "../../components/SelectField/SelectField";
import { Text } from "../../components/Text/Text";
import { YearBars } from "../../components/YearBars/YearBars";
import { YearPartsChooser } from "../../components/YearPartsChooser/YearPartsChooser";
import { CHECK_IN } from "../../copy/checkIn";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { MIN_CHART_MONTHS, monthEndsOf } from "../../features/accounts/accountsModel";
import { CHART_TILE, HISTORY_TILE } from "../../features/accounts/accountTiles";
import { debtsSection, holdingsSection } from "../../features/accounts/holdingsChart";
import { useYourYear } from "../../features/accounts/useAccountsData";
import type { YourYearState } from "../../features/accounts/useAccountsData";
import type { YourYearView } from "../../features/accounts/yourYearModel";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import { usePageLayout } from "../../theme/pageColumn";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** Fewest years worth drawing as bars (UX E7), as web's chart figure. */
const MIN_CHART_YEARS = 3;

export interface YourYearProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** Saved figures show; choosing what shows needs a connection. */
  offline?: boolean;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * "Your year" (feature plan F5; owner, 22 December 2026), as web's `YourYearPage`: recorded
 * balances one calendar year at a time, with the parts the person chose to see. On the same series
 * and charts as net worth history. The hero is the change over the year and always shows.
 */
export function YourYear({
  onSignOut,
  marketingOrigin,
  offline = false,
  now = () => new Date(),
}: YourYearProps) {
  const [year, setYear] = useState<number | null>(null);
  const { state, refresh } = useYourYear(year, now);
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
    <Screen edges={EDGES} column="wide" testID="your-year" onRefresh={refresh}>
      <Text color="secondary">{YOUR_YEAR.description}</Text>
      <Body state={state} offline={offline} onYearChange={setYear} />
    </Screen>
  );
}

function Body({
  state,
  offline,
  onYearChange,
}: {
  state: Exclude<YourYearState, { status: "notSetUp" }>;
  offline: boolean;
  onYearChange: (year: number) => void;
}) {
  const skeleton = useDelayedLoading(state.status === "loading");
  const saves = useProfileSaves();
  if (state.status === "error") {
    return (
      <ErrorState
        heading={CHECK_IN.loadErrorHeading}
        body={
          state.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="your-year-error"
        retryTestID="your-year-retry"
        onRetry={state.retry}
      />
    );
  }
  if (state.status === "loading" || skeleton) {
    return skeleton ? (
      <HeroFigure
        label={YOUR_YEAR.title}
        value={null}
        loading
        loadingLabel={YOUR_YEAR.loading}
        testID="your-year-loading"
      />
    ) : null;
  }
  if (!state.view) {
    return (
      <EmptyState
        title={YOUR_YEAR.emptyTitle}
        description={YOUR_YEAR.empty}
        testID="your-year-empty"
      />
    );
  }
  const pending = saves.pending.yourYearHidden;
  const hidden = pending === undefined ? state.hidden : pending;
  return (
    <>
      <Loaded view={state.view} shown={shownYourYearParts(hidden)} onYearChange={onYearChange} />
      <YearPartsChooser
        hidden={hidden}
        busy={saves.busy.has("yourYear")}
        offline={offline}
        error={saves.errors.yourYear ?? null}
        testID="your-year-parts"
        onChange={(next) =>
          void saves.save("yourYear", { yourYearHidden: next }, YOUR_YEAR.saveFailed)
        }
      />
    </>
  );
}

function Loaded({
  view,
  shown,
  onYearChange,
}: {
  view: YourYearView;
  shown: ReadonlyArray<YourYearPart>;
  onYearChange: (year: number) => void;
}) {
  const { wide } = usePageLayout();
  const { summary, years, holdings, debts, currentMonth } = view;
  const { comparison } = summary;
  const line = yearComparedLine(summary, basisSentence(view.leftOut));
  const shows = (part: YourYearPart) => shown.includes(part);
  const charts = view.recordedMonths >= MIN_CHART_MONTHS;
  const drawYears = years.length >= MIN_CHART_YEARS;
  const chartSummary = yearChartSummary(view, currentMonth);
  const last = view.series.at(-1);
  return (
    <>
      {years.length > 1 ? (
        <FormField label={YOUR_YEAR.yearLabel} testID="your-year-field">
          <SelectField
            label={YOUR_YEAR.yearLabel}
            options={years.map((y) => ({ value: String(y.year), label: yearName(y) }))}
            value={String(summary.year)}
            testID="your-year-select"
            onChange={(value) => onYearChange(Number(value))}
          />
        </FormField>
      ) : null}
      {comparison ? (
        <HeroFigure
          label={yearChangeLabel(summary)}
          value={comparison.netWorthChange}
          signed
          caption={line}
          working={comparison.working}
          testID="your-year-hero"
        />
      ) : (
        <HeroFigure
          label={yearChangeLabel(summary)}
          value={null}
          notSetLabel={YOUR_YEAR.noChange}
          emptyPrompt={line}
          testID="your-year-hero-empty"
        />
      )}
      {!charts && (shows("netWorth") || shows("own") || shows("owe")) ? (
        <Text color="secondary" testID="your-year-few-months">
          {YOUR_YEAR.fewMonths}
        </Text>
      ) : null}
      {charts && shows("netWorth") ? (
        <>
          <SectionHeader
            title={YOUR_YEAR.chartTitle}
            tile={CHART_TILE}
            testID="your-year-net-worth"
          />
          <ChartFigure
            points={view.chart}
            title={YOUR_YEAR.chartTitle}
            summary={chartSummary}
            endLabel={last ? pounds(last.netWorth) : undefined}
            ends={monthEndsOf(view.series)}
            grow={wide}
            drawOnce="your-year"
            testID="your-year-chart"
          />
          <Text testID="your-year-chart-summary" {...SAID_BY_CHART}>
            {chartSummary}
          </Text>
          <CollapsibleDrawer
            label={SHOW_DATA.show}
            openLabel={SHOW_DATA.hide}
            testID="your-year-data"
          >
            <DataList
              rows={view.series.map((p) => ({
                id: p.month,
                label: formatMonth(p.month),
                figure: pounds(p.netWorth),
                note: p.allCarried ? HISTORY.carriedForward : HISTORY.recorded,
              }))}
              testID="your-year-months"
            />
          </CollapsibleDrawer>
        </>
      ) : null}
      {charts && shows("own") && holdings.groups.length > 0 ? (
        <OverTimeSection {...holdingsSection(holdings, currentMonth)} testID="your-year-own" />
      ) : null}
      {charts && shows("owe") && debts.groups.length > 0 ? (
        <OverTimeSection {...debtsSection(debts, currentMonth)} testID="your-year-owe" />
      ) : null}
      {shows("accounts") && comparison && view.accounts.length > 0 ? (
        <CollapsibleDrawer
          label={YOUR_YEAR.showAccounts}
          openLabel={YOUR_YEAR.hideAccounts}
          testID="your-year-accounts"
        >
          <DataList
            caption={changeByAccountCaption(comparison.previousMonth.key, summary.month)}
            rows={view.accounts.map((a) => ({
              id: a.accountId,
              label: `${a.name}${a.isLiability ? HISTORY.owed : ""}`,
              figure: formatSignedChange(a.effect),
              spoken: spokenChange(a.effect),
              detail: { label: formatMonth(summary.month), figure: pounds(a.current) },
              note: sentences(
                `${formatMonth(comparison.previousMonth.key)}: ${
                  a.previous === null ? YOUR_YEAR.notRecorded : pounds(a.previous)
                }.`,
                a.carried ? `${formatMonth(summary.month)}: ${YOUR_YEAR.carried}.` : "",
              ),
            }))}
            testID="your-year-account-rows"
          />
        </CollapsibleDrawer>
      ) : null}
      {shows("years") && years.length > 1 ? (
        <>
          <SectionHeader
            title={YOUR_YEAR.yearsTitle}
            description={YOUR_YEAR.yearsDescription}
            tile={HISTORY_TILE}
            testID="your-year-years"
          />
          {drawYears ? (
            <YearBars
              years={years}
              title={YOUR_YEAR.yearsChartTitle}
              summary={yearsSummary(years)}
              testID="your-year-bars"
            />
          ) : null}
          <Text testID="your-year-bars-summary" {...(drawYears ? SAID_BY_CHART : {})}>
            {yearsSummary(years)}
          </Text>
          {drawYears ? null : (
            <Text color="secondary" testID="your-year-few-years">
              {YOUR_YEAR.fewYears}
            </Text>
          )}
          <CollapsibleDrawer
            label={SHOW_DATA.show}
            openLabel={SHOW_DATA.hide}
            testID="your-year-years-data"
          >
            <DataList
              caption={YOUR_YEAR.yearsTableCaption}
              rows={years.map((y) => ({
                id: String(y.year),
                label: yearName(y),
                figure: pounds(y.netWorth),
                detail: y.comparison
                  ? {
                      label: YOUR_YEAR.change,
                      figure: formatSignedChange(y.comparison.netWorthChange),
                    }
                  : undefined,
                note: formatMonth(y.month),
              }))}
              testID="your-year-year-rows"
            />
          </CollapsibleDrawer>
        </>
      ) : null}
    </>
  );
}

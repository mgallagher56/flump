import { basisSentence, formatSignedChange, HISTORY } from "@flump/copy/accounts";
import {
  YOUR_YEAR,
  yearChangeLabel,
  yearChartSummary,
  yearComparedLine,
  yearName,
  yearsSummary,
} from "@flump/copy/yourYear";
import {
  holdPendingMonth,
  resolveNetWorthScope,
  selectDebtsOverTime,
  selectHoldingsOverTime,
  selectSavedNetWorthSeries,
  selectYearHistory,
  selectYearSummaries,
} from "@flump/finance-engine";
import type {
  AccountDetailInput,
  NetWorthBasis,
  SnapshotAccountInput,
  YearSummary,
} from "@flump/finance-engine";
import { ChartColumn, ChartLine } from "@flump/icons/web";
import {
  Button,
  ChartFigure,
  CollapsibleDrawer,
  controlProps,
  EmptyState,
  FormField,
  HeroFigure,
  InlineAlert,
  PageBody,
  PageHeader,
  PageSection,
  Select,
  Table,
  TBody,
  Td,
  Th,
  THead,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { DebtsOverTimeSection } from "~/features/snapshot/components/DebtsOverTimeSection/DebtsOverTimeSection";
import { HoldingsOverTimeSection } from "~/features/snapshot/components/HoldingsOverTimeSection/HoldingsOverTimeSection";
import { MonthlyChangeTable } from "~/features/snapshot/components/MonthlyChangeTable/MonthlyChangeTable";
import {
  MIN_CHART_MONTHS,
  NetWorthHistoryChart,
} from "~/features/snapshot/components/NetWorthHistoryChart/NetWorthHistoryChart";
import { formatMonth, toChartPoints } from "~/features/snapshot/snapshotModel";
import type { MonthKey } from "~/features/snapshot/snapshotModel";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import type { YourYearParts } from "../../useYourYearParts";
import { YearBars } from "../YearBars/YearBars";
import { YearPartsSheet } from "../YearPartsSheet/YearPartsSheet";
import { accountsBody, chartStack, fewMonthsNote, yearPicker } from "./YourYearPage.styles";

const HISTORY_PATH = "/app/accounts/history";

export interface YourYearPageProps {
  accounts: ReadonlyArray<SnapshotAccountInput>;
  accountDetails: ReadonlyArray<AccountDetailInput>;
  /** The user's net worth choices: every year is computed under them, as on every other page. */
  basis: NetWorthBasis;
  /** The current Europe/London month. */
  currentMonth: MonthKey;
  /** This month's check-in is completed (CH-3): until then its balances are not recorded. */
  checkedIn: boolean;
  /** The year asked for; the latest recorded one when null or not a recorded year. */
  year: number | null;
  onYearChange: (year: number) => void;
  parts: YourYearParts;
}

/** Every year in order, for "Show data". No sorting: the years are not a ranking. */
const YearsTable: FC<{ years: ReadonlyArray<YearSummary> }> = ({ years }) => {
  const { formatCurrency } = useFormatCurrency();
  return (
    <Table caption={YOUR_YEAR.yearsTableCaption}>
      <THead>
        <tr>
          <Th>{YOUR_YEAR.yearLabel}</Th>
          <Th numeric>{YOUR_YEAR.netWorth}</Th>
          <Th numeric>{YOUR_YEAR.change}</Th>
          <Th text>{YOUR_YEAR.lastMonth}</Th>
        </tr>
      </THead>
      <TBody>
        {years.map((y) => (
          <tr key={y.year}>
            <Th scope="row">{yearName(y)}</Th>
            <Td numeric>{formatCurrency(y.netWorth)}</Td>
            <Td numeric>
              {y.comparison
                ? formatSignedChange(y.comparison.netWorthChange)
                : HISTORY.noEarlierMonth}
            </Td>
            <Td text>{formatMonth(y.month)}</Td>
          </tr>
        ))}
      </TBody>
    </Table>
  );
};

/**
 * "Your year" (feature plan F5; owner, 22 December 2026): recorded balances one calendar year at a
 * time, with the parts the person chose to see. Saved data only, on net worth history's series and
 * charts, so the two pages always agree. The hero is the change over the year and always shows.
 */
export const YourYearPage: FC<YourYearPageProps> = ({
  accounts,
  accountDetails,
  basis,
  currentMonth,
  checkedIn,
  year,
  onYearChange,
  parts,
}) => {
  const [choosing, setChoosing] = useState(false);
  const { leftOut, series, years } = useMemo(() => {
    const out = resolveNetWorthScope(accounts, basis).leftOut;
    const all = holdPendingMonth(
      selectSavedNetWorthSeries(accounts, accountDetails, currentMonth, basis),
      { accounts, details: accountDetails, currentMonth, checkedIn },
    );
    return { leftOut: out, series: all, years: selectYearSummaries(all, currentMonth, out) };
  }, [accounts, accountDetails, currentMonth, basis, checkedIn]);
  const chosen = years.find((y) => y.year === year) ?? years.at(-1);
  const view = useMemo(() => {
    const history = chosen ? selectYearHistory(series, accounts, years, chosen.year) : null;
    if (!history) {
      return null;
    }
    const options = { endsAtSavedBalances: history.summary.isCurrent };
    return {
      ...history,
      holdings: selectHoldingsOverTime(history.series, accounts, leftOut, options),
      debts: selectDebtsOverTime(history.series, accounts, leftOut, options),
    };
  }, [series, accounts, years, chosen, leftOut]);

  const header = (
    <>
      <BackLink to={HISTORY_PATH}>{YOUR_YEAR.back}</BackLink>
      <PageHeader
        actions={
          view ? (
            <Button
              id="your-year-choose"
              onClick={() => setChoosing(true)}
              type="button"
              variant="secondary"
            >
              {YOUR_YEAR.choose}
            </Button>
          ) : undefined
        }
        description={YOUR_YEAR.description}
        title={YOUR_YEAR.title}
      />
    </>
  );

  if (!view) {
    return (
      <PageBody id="your-year">
        {header}
        <EmptyState
          action={
            <Button asChild>
              <Link to={HISTORY_PATH}>{YOUR_YEAR.back}</Link>
            </Button>
          }
          description={YOUR_YEAR.empty}
          id="your-year-empty"
          title={YOUR_YEAR.emptyTitle}
        />
      </PageBody>
    );
  }

  const { summary, holdings, debts } = view;
  const { comparison } = summary;
  const line = yearComparedLine(summary, basisSentence(leftOut));
  const shows = (part: YourYearParts["shown"][number]) => parts.shown.includes(part);
  const charts = view.recordedMonths >= MIN_CHART_MONTHS;

  return (
    <PageBody id="your-year">
      {header}

      {/* A save can fail after the sheet is closed, and the part comes back: say why. */}
      {parts.error && !choosing ? <InlineAlert tone="danger">{parts.error}</InlineAlert> : null}

      {years.length > 1 ? (
        <FormField className={yearPicker()} label={YOUR_YEAR.yearLabel}>
          {(field) => (
            <Select
              {...controlProps(field)}
              onChange={(e) => onYearChange(Number(e.target.value))}
              options={years.map((y) => ({ value: String(y.year), label: yearName(y) }))}
              value={String(summary.year)}
            />
          )}
        </FormField>
      ) : null}

      {comparison ? (
        <HeroFigure
          label={yearChangeLabel(summary)}
          subline={line}
          value={comparison.netWorthChange}
          valueFormat={{ fractionDigits: 0, signDisplay: "always" }}
          working={comparison.working}
          workingId="your-year-change-working"
        />
      ) : (
        <HeroFigure
          emptyPrompt={line}
          label={yearChangeLabel(summary)}
          notSetLabel={YOUR_YEAR.noChange}
        />
      )}

      {!charts && (shows("netWorth") || shows("own") || shows("owe")) ? (
        <p className={fewMonthsNote()} id="your-year-few-months">
          {YOUR_YEAR.fewMonths}
        </p>
      ) : null}

      {charts && shows("netWorth") ? (
        <PageSection
          icon={ChartLine}
          id="your-year-net-worth"
          title={YOUR_YEAR.chartTitle}
          tone="neutral"
        >
          <NetWorthHistoryChart
            points={toChartPoints(view.series)}
            recordedMonths={view.recordedMonths}
            summary={yearChartSummary(view, currentMonth)}
          />
        </PageSection>
      ) : null}

      {charts && shows("own") && holdings.groups.length > 0 ? (
        <HoldingsOverTimeSection currentMonth={currentMonth} holdings={holdings} />
      ) : null}

      {charts && shows("owe") && debts.groups.length > 0 ? (
        <DebtsOverTimeSection currentMonth={currentMonth} debts={debts} />
      ) : null}

      {shows("accounts") && comparison && view.accounts.length > 0 ? (
        <CollapsibleDrawer
          className={accountsBody()}
          title={YOUR_YEAR.showAccounts}
          variant="quiet"
        >
          <MonthlyChangeTable
            key={summary.year}
            month={summary.month}
            previousMonth={comparison.previousMonth.key}
            rows={view.accounts}
          />
        </CollapsibleDrawer>
      ) : null}

      {shows("years") && years.length > 1 ? (
        <PageSection
          description={YOUR_YEAR.yearsDescription}
          icon={ChartColumn}
          id="your-year-years"
          title={YOUR_YEAR.yearsTitle}
          tone="neutral"
        >
          <div className={chartStack()}>
            <ChartFigure
              headingLevel="h3"
              hideTitle
              notEnoughDataText={YOUR_YEAR.fewYears}
              pointCount={years.length}
              summary={yearsSummary(years)}
              title={YOUR_YEAR.yearsChartTitle}
            >
              <YearBars years={years} />
            </ChartFigure>
            <ChartDataRow
              table={<YearsTable years={years} />}
              tableName={YOUR_YEAR.yearsDataName}
            />
          </div>
        </PageSection>
      ) : null}

      <YearPartsSheet onOpenChange={setChoosing} open={choosing} parts={parts} />
    </PageBody>
  );
};

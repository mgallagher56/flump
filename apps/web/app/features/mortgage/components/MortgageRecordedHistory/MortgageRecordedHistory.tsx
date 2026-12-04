import { mortgageHistoryMonthName } from "@flump/finance-engine";
import type {
  MortgageHistory,
  MortgageHistorySource,
  MortgageScheduleMissing,
} from "@flump/finance-engine";
import { ChartLine } from "@flump/icons/web";
import {
  CollapsibleDrawer,
  FigureWorking,
  formatMonthTick,
  PageSection,
  Table,
  TBody,
  Td,
  THead,
  Th,
  Tr,
} from "@repo/ui";
import type { FC, ReactNode } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  block,
  blockText,
  blockTitle,
  figureLabel,
  figureRow,
  figureValue,
  legend,
  monthTable,
  stack,
} from "./MortgageRecordedHistory.styles";

export interface MortgageRecordedHistoryProps {
  /** The selected mortgage's recorded history (`selectMortgageHistory`). */
  history: MortgageHistory;
}

type Format = (value: number) => string;

/** The section's fixed words. */
export const MORTGAGE_HISTORY_COPY = {
  title: "Your recorded balances",
  description:
    "Your mortgage balance as recorded each month, beside the schedule, your equity and your savings.",
  showHistory: "Show your recorded balances",
  scheduleTitle: "Against the repayment schedule",
  interestOnlyScheduleTitle: "Against the interest-only schedule",
  jointSchedule:
    "These are the whole loan, held jointly. Equity and savings below use your share of it, as net worth does.",
  equityTitle: "Equity over time",
  equityText: "Your property value less your mortgage balance.",
  jointEquityText: "Your share of the property value less your share of the mortgage balance.",
  balanceColumn: "Balance",
  wholeLoanColumn: "Whole loan",
  mortgageColumn: "Mortgage",
  shareColumn: "Your share of the mortgage",
  savingsTitle: "Savings and your mortgage balance",
  showSchedule: "Show balances by month",
  showEquity: "Show equity by month",
  showSavings: "Show savings by month",
  legend:
    "Carried means no balance was recorded that month, so the last one recorded is used. Saved means this month's saved balance, not yet recorded.",
  notAllRecorded: "Not all recorded",
} as const;

/** "Recorded each month since January 2026." Inside the drawer, so the date is no closed figure. */
export const historySince = (firstMonth: string): string =>
  `Recorded each month since ${mortgageHistoryMonthName(firstMonth)}.`;

/** What the schedule is, said plainly, or what it is missing. Never a guess. */
export const scheduleSentence = (history: MortgageHistory): string => {
  const { schedule, missing } = history.reconciliation;
  if (!schedule) {
    return missingScheduleSentence(missing);
  }
  const from = mortgageHistoryMonthName(schedule.baseMonth);
  return schedule.kind === "interest-only"
    ? `Your mortgage is interest-only, so the schedule stays at the balance recorded in ${from}.`
    : `The schedule starts from your balance recorded in ${from} and uses today's saved interest rate and monthly payment for every month.`;
};

const MISSING_WORDS: Record<MortgageScheduleMissing, string> = {
  rate: "interest rate",
  payment: "monthly payment",
};

/** "There is no schedule to compare with, as your interest rate is not saved." */
export const missingScheduleSentence = (
  missing: ReadonlyArray<MortgageScheduleMissing>,
): string => {
  const words = missing.map((m) => MISSING_WORDS[m]).join(" and ");
  return `There is no schedule to compare with, as your ${words} ${missing.length > 1 ? "are" : "is"} not saved.`;
};

/** "£108 above the schedule", worded the same either way (advice policy R1). */
export const differenceText = (difference: number, format: Format): string => {
  if (difference === 0) {
    return "The same as the schedule";
  }
  return `${format(Math.abs(difference))} ${difference > 0 ? "above" : "below"} the schedule`;
};

/**
 * When savings first reached the balance, as a fact (never a suggestion either way). The month
 * counts only when every balance in it was recorded; a month reached on carried, saved or missing
 * balances is named as such, never as the plain first month.
 */
export const crossoverSentence = (history: MortgageHistory): string | null => {
  const savings = history.savings;
  if (!savings) {
    return null;
  }
  const { crossover, firstReached } = savings;
  if (!firstReached) {
    return "Your savings were below your mortgage balance in every month shown.";
  }
  const reached = mortgageHistoryMonthName(firstReached.month);
  if (crossover && crossover.month === firstReached.month) {
    return `Your savings first reached your mortgage balance in ${reached}.`;
  }
  const notAll = `Your savings first reached your mortgage balance in ${reached}, a month where not every balance was recorded.`;
  return crossover
    ? `${notAll} With every balance recorded, they first reached it in ${mortgageHistoryMonthName(crossover.month)}.`
    : notAll;
};

const SOURCE_WORDS: Record<MortgageHistorySource, string | undefined> = {
  recorded: undefined,
  carried: "Carried",
  saved: "Saved",
};

const shortMonth = (month: string): string => formatMonthTick(month);

/** A figure with a real minus sign below zero and, when `plus`, a plus sign above it. */
export const signedText = (value: number, format: Format, plus = false): string => {
  const sign = value < 0 ? "\u2212" : value > 0 && plus ? "+" : "";
  return `${sign}${format(Math.abs(value))}`;
};

const HistoryBlock: FC<{
  id: string;
  title: string;
  text: ReactNode;
  children?: ReactNode;
}> = ({ id, title, text, children }) => (
  <section aria-labelledby={`${id}-title`} className={block()} data-testid={id} id={id}>
    <h3 className={blockTitle()} id={`${id}-title`}>
      {title}
    </h3>
    <p className={blockText()}>{text}</p>
    {children}
  </section>
);

/**
 * The part's one figure. The value has its own element, with the id its working names (the
 * working's id less "-working"), so the figure and its working pair up.
 */
const FigureLine: FC<{ id: string; label: string; value: string; children?: ReactNode }> = ({
  id,
  label,
  value,
  children,
}) => (
  <div className={figureRow()}>
    <span className={figureLabel()}>{label}</span>
    <span className={figureValue()} data-figure id={id}>
      {value}
    </span>
    {children}
  </div>
);

/**
 * The selected mortgage's recorded balances (E30 v2 V3): against the repayment schedule from its
 * saved rate and payment, equity in the linked property, and savings beside the balance. Saved data
 * only. Each part shows one figure with its working; the months sit in a quiet drawer, and the
 * whole section sits in a quiet drawer, closed, to keep the page's figure budget. On a joint
 * mortgage the schedule is the whole loan and equity and savings are at the user's share, each
 * said on screen.
 */
export const MortgageRecordedHistory: FC<MortgageRecordedHistoryProps> = ({ history }) => {
  const { formatCurrency } = useFormatCurrency();
  const format: Format = (value) => formatCurrency(value, { maximumFractionDigits: 0 });
  const { reconciliation, equity, savings } = history;
  const latest = reconciliation.latest;
  const crossover = crossoverSentence(history);
  // A joint mortgage: the schedule is the whole loan, as the page's balance is; equity and
  // savings are at the user's share, as "Your equity" and net worth are (E34).
  const jointMortgage = history.mortgageSharePercent !== null;
  const scheduleText = jointMortgage
    ? `${scheduleSentence(history)} ${MORTGAGE_HISTORY_COPY.jointSchedule}`
    : scheduleSentence(history);
  const mortgageColumn = jointMortgage
    ? MORTGAGE_HISTORY_COPY.shareColumn
    : MORTGAGE_HISTORY_COPY.mortgageColumn;

  return (
    <PageSection
      description={MORTGAGE_HISTORY_COPY.description}
      domain="mortgage"
      icon={ChartLine}
      id="mortgage-history"
      title={MORTGAGE_HISTORY_COPY.title}
    >
      {/* Closed by default: the page's figure budget (UX H4, at most 12) has no room for these. */}
      <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showHistory} variant="quiet">
        <div className={stack()}>
          <p className={legend()}>{historySince(history.firstMonth)}</p>
          <HistoryBlock
            id="mortgage-history-schedule"
            text={scheduleText}
            title={
              reconciliation.schedule?.kind === "interest-only"
                ? MORTGAGE_HISTORY_COPY.interestOnlyScheduleTitle
                : MORTGAGE_HISTORY_COPY.scheduleTitle
            }
          >
            {latest && latest.difference !== null && reconciliation.working ? (
              <FigureLine
                id="mortgage-history-schedule-difference"
                label={`Difference in ${mortgageHistoryMonthName(latest.month)}`}
                value={differenceText(latest.difference, format)}
              >
                <FigureWorking
                  id="mortgage-history-schedule-difference-working"
                  working={reconciliation.working}
                />
              </FigureLine>
            ) : null}
            <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showSchedule} variant="quiet">
              <Table className={monthTable()} caption="Recorded balance and schedule by month">
                <THead>
                  <Tr>
                    <Th>Month</Th>
                    <Th numeric>
                      {jointMortgage
                        ? MORTGAGE_HISTORY_COPY.wholeLoanColumn
                        : MORTGAGE_HISTORY_COPY.balanceColumn}
                    </Th>
                    {reconciliation.schedule ? (
                      <>
                        <Th numeric>Schedule</Th>
                        <Th numeric>Difference</Th>
                      </>
                    ) : null}
                  </Tr>
                </THead>
                <TBody>
                  {reconciliation.rows.map((r) => (
                    <Tr key={r.month}>
                      <Th scope="row">{shortMonth(r.month)}</Th>
                      <Td numeric secondary={SOURCE_WORDS[r.balanceSource]}>
                        {format(r.balance)}
                      </Td>
                      {reconciliation.schedule ? (
                        <>
                          <Td numeric>{r.schedule === null ? "" : format(r.schedule)}</Td>
                          <Td numeric>
                            {r.difference === null ? "" : signedText(r.difference, format, true)}
                          </Td>
                        </>
                      ) : null}
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </CollapsibleDrawer>
          </HistoryBlock>

          {equity ? (
            <HistoryBlock
              id="mortgage-history-equity"
              text={
                equity.joint
                  ? MORTGAGE_HISTORY_COPY.jointEquityText
                  : MORTGAGE_HISTORY_COPY.equityText
              }
              title={MORTGAGE_HISTORY_COPY.equityTitle}
            >
              <FigureLine
                id="mortgage-history-equity-latest"
                label={`Equity in ${mortgageHistoryMonthName(equity.latest.month)}`}
                value={signedText(equity.latest.equity, format)}
              >
                <FigureWorking
                  id="mortgage-history-equity-latest-working"
                  working={equity.working}
                />
              </FigureLine>
              <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showEquity} variant="quiet">
                <Table
                  className={monthTable()}
                  caption="Property value, mortgage balance and equity by month"
                >
                  <THead>
                    <Tr>
                      <Th>Month</Th>
                      <Th numeric>Property</Th>
                      <Th numeric>{mortgageColumn}</Th>
                      <Th numeric>Equity</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {equity.rows.map((r) => (
                      <Tr key={r.month}>
                        <Th scope="row">{shortMonth(r.month)}</Th>
                        <Td numeric secondary={SOURCE_WORDS[r.propertySource]}>
                          {format(r.propertyValue)}
                        </Td>
                        <Td numeric secondary={SOURCE_WORDS[r.balanceSource]}>
                          {format(r.balance)}
                        </Td>
                        <Td numeric>{signedText(r.equity, format)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </CollapsibleDrawer>
            </HistoryBlock>
          ) : null}

          {savings && crossover ? (
            <HistoryBlock
              id="mortgage-history-savings"
              text={crossover}
              title={MORTGAGE_HISTORY_COPY.savingsTitle}
            >
              <FigureLine
                id="mortgage-history-savings-latest"
                label={`Savings in ${mortgageHistoryMonthName(savings.latest.month)}`}
                value={format(savings.latest.savings)}
              >
                <FigureWorking
                  id="mortgage-history-savings-latest-working"
                  working={savings.working}
                />
              </FigureLine>
              <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showSavings} variant="quiet">
                <Table className={monthTable()} caption="Savings and mortgage balance by month">
                  <THead>
                    <Tr>
                      <Th>Month</Th>
                      <Th numeric>Savings</Th>
                      <Th numeric>{mortgageColumn}</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {savings.rows.map((r) => (
                      <Tr key={r.month}>
                        <Th scope="row">{shortMonth(r.month)}</Th>
                        <Td
                          numeric
                          secondary={
                            r.savingsCarried ? MORTGAGE_HISTORY_COPY.notAllRecorded : undefined
                          }
                        >
                          {format(r.savings)}
                        </Td>
                        <Td numeric secondary={SOURCE_WORDS[r.balanceSource]}>
                          {format(r.balance)}
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </CollapsibleDrawer>
            </HistoryBlock>
          ) : null}

          <p className={legend()}>{MORTGAGE_HISTORY_COPY.legend}</p>
        </div>
      </CollapsibleDrawer>
    </PageSection>
  );
};

export default MortgageRecordedHistory;

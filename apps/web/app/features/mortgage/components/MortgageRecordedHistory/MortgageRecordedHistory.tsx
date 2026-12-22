import {
  crossoverSentence,
  differenceLabel,
  differenceText,
  equityLabel,
  historySince,
  MORTGAGE_HISTORY_COPY,
  savingsLabel,
  scheduleSentence,
  signedText,
  SOURCE_WORDS,
} from "@flump/copy/mortgageHistory";
import type { MortgageHistory } from "@flump/finance-engine";
import { ChartLine } from "@flump/icons/web";
import {
  CollapsibleDrawer,
  CollapsibleSection,
  FigureWorking,
  formatMonthTick,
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

const shortMonth = (month: string): string => formatMonthTick(month);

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
    // Closed by default (collapsible sections spec): the page's figure budget (UX H4, at most 12)
    // has no room for these, and closed it shows its description, no figure.
    <CollapsibleSection
      description={MORTGAGE_HISTORY_COPY.description}
      domain="mortgage"
      icon={ChartLine}
      id="mortgage-history"
      persistKey="mortgage.recorded-balances"
      title={MORTGAGE_HISTORY_COPY.title}
    >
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
              label={differenceLabel(latest.month)}
              value={differenceText(latest.difference, format)}
            >
              <FigureWorking
                id="mortgage-history-schedule-difference-working"
                working={reconciliation.working}
              />
            </FigureLine>
          ) : null}
          <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showSchedule} variant="quiet">
            <Table className={monthTable()} caption={MORTGAGE_HISTORY_COPY.scheduleCaption}>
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
                      <Th numeric>{MORTGAGE_HISTORY_COPY.schedule}</Th>
                      <Th numeric>{MORTGAGE_HISTORY_COPY.difference}</Th>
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
              label={equityLabel(equity.latest.month)}
              value={signedText(equity.latest.equity, format)}
            >
              <FigureWorking id="mortgage-history-equity-latest-working" working={equity.working} />
            </FigureLine>
            <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showEquity} variant="quiet">
              <Table className={monthTable()} caption={MORTGAGE_HISTORY_COPY.equityCaption}>
                <THead>
                  <Tr>
                    <Th>Month</Th>
                    <Th numeric>{MORTGAGE_HISTORY_COPY.property}</Th>
                    <Th numeric>{mortgageColumn}</Th>
                    <Th numeric>{MORTGAGE_HISTORY_COPY.equity}</Th>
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
              label={savingsLabel(savings.latest.month)}
              value={format(savings.latest.savings)}
            >
              <FigureWorking
                id="mortgage-history-savings-latest-working"
                working={savings.working}
              />
            </FigureLine>
            <CollapsibleDrawer title={MORTGAGE_HISTORY_COPY.showSavings} variant="quiet">
              <Table className={monthTable()} caption={MORTGAGE_HISTORY_COPY.savingsCaption}>
                <THead>
                  <Tr>
                    <Th>Month</Th>
                    <Th numeric>{MORTGAGE_HISTORY_COPY.savings}</Th>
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
    </CollapsibleSection>
  );
};

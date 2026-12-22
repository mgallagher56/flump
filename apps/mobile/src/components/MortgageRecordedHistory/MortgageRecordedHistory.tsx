import { formatMonth, pounds } from "@flump/copy/accounts";
import {
  crossoverSentence,
  differenceLabel,
  differenceText,
  equityLabel,
  hideLabel,
  historySince,
  MORTGAGE_HISTORY_COPY as COPY,
  savingsLabel,
  scheduleSentence,
  signedText,
  SOURCE_WORDS,
} from "@flump/copy/mortgageHistory";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine/accounts";
import type { MortgageHistory, MortgageHistorySource } from "@flump/finance-engine/mortgage";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { DataList } from "../DataList/DataList";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { Text } from "../Text/Text";
import { createStyles } from "./MortgageRecordedHistory.styles";

export interface MortgageRecordedHistoryProps {
  /** The shown mortgage's recorded history (`selectMortgageHistory`). */
  history: MortgageHistory;
  testID?: string;
}

/** Notes beside a month's figure, joined: "Carried", "Mortgage: £186,000". */
const note = (...parts: ReadonlyArray<string | undefined | null>): string | null =>
  parts.filter(Boolean).join(". ") || null;

/** A figure with web's source word beside it, as web's cell holds it under the figure: "£186,000, Carried". */
const withSource = (figure: string, source: MortgageHistorySource): string => {
  const word = SOURCE_WORDS[source];
  return word ? `${figure}, ${word}` : figure;
};

/** One part's title and words, as web's `HistoryBlock`. */
function Block({
  title,
  text,
  children,
  testID,
}: {
  title: string;
  text: string;
  children: ReactNode;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.block} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {title}
      </Text>
      <Text color="secondary">{text}</Text>
      {children}
    </View>
  );
}

/** The part's one figure beside its working, one element to a screen reader. */
function FigureLine({
  label,
  value,
  working,
  testID,
}: {
  label: string;
  value: string;
  working: FigureWorkingModel;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <FigureWorking working={working} testID={`${testID}-working`}>
      <View
        accessible
        accessibilityLabel={`${label}, ${value}`}
        style={styles.figureLine}
        testID={testID}
      >
        <Text>{label}</Text>
        <Text tabular textStyle="label.md">
          {value}
        </Text>
      </View>
    </FigureWorking>
  );
}

/**
 * The shown mortgage's recorded balances (E30 v2 V3), as web's `MortgageRecordedHistory` on a
 * phone: against the repayment schedule from its saved rate and payment, equity in the linked
 * property, and savings beside the balance. Saved data only. Each part shows one figure with its
 * working and its months behind a drawer; the whole section starts closed, for the page's figure
 * budget. On a joint mortgage the schedule is the whole loan and equity and savings are at the
 * user's share, each said on screen.
 */
export function MortgageRecordedHistory({
  history,
  testID = "mortgage-history",
}: MortgageRecordedHistoryProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { reconciliation, equity, savings } = history;
  const latest = reconciliation.latest;
  const crossover = crossoverSentence(history);
  const joint = history.mortgageSharePercent !== null;
  const scheduleText = joint
    ? `${scheduleSentence(history)} ${COPY.jointSchedule}`
    : scheduleSentence(history);
  const mortgageColumn = joint ? COPY.shareColumn : COPY.mortgageColumn;
  return (
    <CollapsibleSection
      title={COPY.title}
      description={COPY.description}
      tile={{ name: "chart-line", tone: "teal" }}
      persistKey="mortgage.recorded-balances"
      testID={testID}
    >
      <View style={styles.stack}>
        <Text color="secondary">{historySince(history.firstMonth)}</Text>
        <Block
          title={
            reconciliation.schedule?.kind === "interest-only"
              ? COPY.interestOnlyScheduleTitle
              : COPY.scheduleTitle
          }
          text={scheduleText}
          testID={`${testID}-schedule`}
        >
          {latest && latest.difference !== null && reconciliation.working ? (
            <FigureLine
              label={differenceLabel(latest.month)}
              value={differenceText(latest.difference, pounds)}
              working={reconciliation.working}
              testID={`${testID}-schedule-difference`}
            />
          ) : null}
          <CollapsibleDrawer
            label={COPY.showSchedule}
            openLabel={hideLabel(COPY.showSchedule)}
            testID={`${testID}-schedule-data`}
          >
            <DataList
              caption={COPY.scheduleCaption}
              rows={reconciliation.rows.map((r) => ({
                id: r.month,
                label: formatMonth(r.month),
                figure: pounds(r.balance),
                detail:
                  r.schedule === null
                    ? undefined
                    : { label: COPY.schedule, figure: pounds(r.schedule) },
                note: note(
                  // Web names this column "Whole loan" on a joint mortgage: the share is used below.
                  joint ? COPY.wholeLoanColumn : null,
                  SOURCE_WORDS[r.balanceSource],
                  r.difference === null
                    ? null
                    : `${COPY.difference}: ${signedText(r.difference, pounds, true)}`,
                ),
              }))}
              testID={`${testID}-schedule-months`}
            />
          </CollapsibleDrawer>
        </Block>

        {equity ? (
          <Block
            title={COPY.equityTitle}
            text={equity.joint ? COPY.jointEquityText : COPY.equityText}
            testID={`${testID}-equity`}
          >
            <FigureLine
              label={equityLabel(equity.latest.month)}
              value={signedText(equity.latest.equity, pounds)}
              working={equity.working}
              testID={`${testID}-equity-latest`}
            />
            <CollapsibleDrawer
              label={COPY.showEquity}
              openLabel={hideLabel(COPY.showEquity)}
              testID={`${testID}-equity-data`}
            >
              <DataList
                caption={COPY.equityCaption}
                rows={equity.rows.map((r) => ({
                  id: r.month,
                  label: formatMonth(r.month),
                  figure: signedText(r.equity, pounds),
                  detail: {
                    label: COPY.property,
                    figure: withSource(pounds(r.propertyValue), r.propertySource),
                  },
                  note: `${mortgageColumn}: ${withSource(pounds(r.balance), r.balanceSource)}`,
                }))}
                testID={`${testID}-equity-months`}
              />
            </CollapsibleDrawer>
          </Block>
        ) : null}

        {savings && crossover ? (
          <Block title={COPY.savingsTitle} text={crossover} testID={`${testID}-savings`}>
            <FigureLine
              label={savingsLabel(savings.latest.month)}
              value={pounds(savings.latest.savings)}
              working={savings.working}
              testID={`${testID}-savings-latest`}
            />
            <CollapsibleDrawer
              label={COPY.showSavings}
              openLabel={hideLabel(COPY.showSavings)}
              testID={`${testID}-savings-data`}
            >
              <DataList
                caption={COPY.savingsCaption}
                rows={savings.rows.map((r) => ({
                  id: r.month,
                  label: formatMonth(r.month),
                  figure: pounds(r.savings),
                  detail: {
                    label: mortgageColumn,
                    figure: withSource(pounds(r.balance), r.balanceSource),
                  },
                  note: r.savingsCarried ? COPY.notAllRecorded : null,
                }))}
                testID={`${testID}-savings-months`}
              />
            </CollapsibleDrawer>
          </Block>
        ) : null}

        <Text textStyle="body.sm" color="secondary">
          {COPY.legend}
        </Text>
      </View>
    </CollapsibleSection>
  );
}

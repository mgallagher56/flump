import { SHOW_DATA } from "@flump/copy/accounts";
import {
  interestCompared,
  leftOverLabel,
  ORDERS,
  PAY_EXTRA,
  payExtraFigure,
  payExtraSummary,
} from "@flump/copy/debt";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { payExtraLeftOver, selectPayExtra } from "@flump/finance-engine/debt";
import type { AvalancheVsSnowballComparison, PayoffOrder } from "@flump/finance-engine/debt";
import { formatIsoMonthYear } from "@flump/finance-engine/mortgage";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { formatWholePounds } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { createStyles } from "./PayExtraTool.styles";

export interface PayExtraToolProps {
  /** The engine's three schedules at the typed extra payment. */
  comparison: AvalancheVsSnowballComparison;
  /** The debts in the payoff plan today, added up by the engine: the table's first row. */
  startBalance: number;
  /** The typed extra payment, or null while blank. */
  extra: number | null;
  onExtraChange: (value: number | null) => void;
  order: PayoffOrder;
  onOrderChange: (order: PayoffOrder) => void;
  /** What the budget leaves over each month, or null with no budget income. */
  monthlySurplus: number | null;
  /** What that figure leaves out, said under it. */
  monthlySurplusLeavesOut?: string | null;
  /** False with a rate missing or a minimum estimated: "Interest this year" is left out, as web. */
  interestKnown: boolean;
  /** Opens the Budget tab, when there is no budget to read the left over from. */
  onSetUpBudget?: () => void;
  /** The month the table counts from. Defaults to now. */
  today?: Date;
  /** Defaults to "pay-extra". */
  testID?: string;
}

/** "Sep 2029" for the month `offset` months from today's London month, as web's `monthLabel`. */
function monthLabel(offset: number, today: Date): string {
  const [year = Number.NaN, month = Number.NaN] = getUkCalendarDate(today).split("-").map(Number);
  const count = year * 12 + (month - 1) + offset;
  const key = `${Math.floor(count / 12)}-${String((count % 12) + 1).padStart(2, "0")}-01`;
  return formatIsoMonthYear(key) ?? key;
}

/**
 * Web's "Pay extra each month" (E12 S11), with a typed amount in place of the slider and web's
 * yearly table and summary sentence in place of its chart: the extra payment, the payoff order,
 * the change as the outcome (a prompt at £0, since the debt-free date is in the strip above), one
 * supporting row, and the table behind "Show data". On a wide page the extra payment sits beside
 * the rest, as web's `SimulatorSplitLayout` (tablet plan, piece 3). Every figure is the engine's
 * (`selectPayExtra`); it reads and writes scenario state only, never saved data.
 */
export function PayExtraTool({
  comparison,
  startBalance,
  extra,
  onExtraChange,
  order,
  onOrderChange,
  monthlySurplus,
  monthlySurplusLeavesOut = null,
  interestKnown,
  onSetUpBudget,
  today = new Date(),
  testID = "pay-extra",
}: PayExtraToolProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unreadable = useUnreadable({ extra });
  const extraPayment = extra ?? 0;
  const payExtra = useMemo(
    () => selectPayExtra({ comparison, strategy: order, extraPayment, startBalance }),
    [comparison, order, extraPayment, startBalance],
  );
  const { leftOver, useTarget } = payExtraLeftOver(monthlySurplus);
  const active = ORDERS.find((o) => o.value === order) ?? ORDERS[0];
  const outcome = payExtraFigure(payExtra.outcome);
  const label = payExtra.showBaseline ? PAY_EXTRA.withExtra : PAY_EXTRA.atMinimum;
  const figure = payExtra.showBaseline
    ? [outcome.leadIn, outcome.figure].filter(Boolean).join(" ")
    : PAY_EXTRA.emptyPrompt;
  const note =
    payExtra.showBaseline && payExtra.paidOff ? interestCompared(payExtra.interestLess) : null;
  const interestRow = interestKnown
    ? {
        label: payExtra.showBaseline ? PAY_EXTRA.interestWithExtra : PAY_EXTRA.interestAtMinimum,
        value: formatWholePounds(
          payExtra.showBaseline ? payExtra.interestYearScenario : payExtra.interestYearMinimum,
        ),
      }
    : null;
  const summary = payExtra.paidOff
    ? payExtraSummary(payExtra.active.months, payExtra.active.totalInterest, active.label)
    : PAY_EXTRA.summaryNotPaid;

  // Web's split: the extra payment and its left-over help on the left, the payoff order, the
  // outcome and the table on the right on a wide page; stacked 16 apart, as before, anywhere else.
  // One tree, so the typed figure and an open table stay as the tablet turns.
  const controls = (
    <>
      <FormField
        label={PAY_EXTRA.extra}
        hint={PAY_EXTRA.extraInfo}
        error={unreadable.has("extra") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={extra}
          onValueChange={unreadable.read("extra", (value) => onExtraChange(value))}
          accessibilityLabel={PAY_EXTRA.extra}
          accessibilityHint={PAY_EXTRA.extraInfo}
          testID={`${testID}-extra`}
        />
      </FormField>
      {monthlySurplus === null ? (
        onSetUpBudget ? (
          <Button
            label={PAY_EXTRA.setUpBudget}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID={`${testID}-set-up-budget`}
            onPress={onSetUpBudget}
          />
        ) : null
      ) : leftOver > 0 && extraPayment !== useTarget ? (
        // The button alone names the amount, so it is said once; once used, it hides.
        <Button
          label={leftOverLabel(leftOver)}
          variant="secondary"
          size="sm"
          testID={`${testID}-use-left-over`}
          onPress={() => {
            unreadable.clear();
            onExtraChange(useTarget);
          }}
        />
      ) : null}
      {monthlySurplus !== null && monthlySurplusLeavesOut ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-left-over-note`}>
          {monthlySurplusLeavesOut}
        </Text>
      ) : null}
    </>
  );
  const results = (
    <>
      <OptionList
        label={PAY_EXTRA.order}
        hint={payExtra.sameResult ? PAY_EXTRA.sameResult : active.hint}
        options={ORDERS}
        value={order}
        onChange={onOrderChange}
        testID={`${testID}-order`}
      />
      <View
        accessible
        accessibilityLabel={[
          label,
          figure,
          note,
          interestRow && `${interestRow.label}, ${interestRow.value}`,
        ]
          .filter(Boolean)
          .join(", ")}
        style={styles.result}
        testID={`${testID}-result`}
      >
        <Text textStyle="label.md" color="secondary">
          {label}
        </Text>
        <Text
          textStyle={payExtra.showBaseline ? "heading.md" : "body.md"}
          color={payExtra.showBaseline ? "primary" : "secondary"}
          tabular
          testID={`${testID}-outcome`}
        >
          {figure}
        </Text>
        {note ? (
          <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-note`}>
            {note}
          </Text>
        ) : null}
        {interestRow ? (
          <Text textStyle="body.sm" tabular testID={`${testID}-interest-year`}>
            {`${interestRow.label}: ${interestRow.value}`}
          </Text>
        ) : null}
      </View>
      <View style={styles.table}>
        <Text textStyle="label.md">{PAY_EXTRA.chartTitle}</Text>
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-summary`}>
          {summary}
        </Text>
        <CollapsibleDrawer
          label={SHOW_DATA.show}
          openLabel={SHOW_DATA.hide}
          testID={`${testID}-data`}
        >
          <DataList
            caption={PAY_EXTRA.tableCaption}
            rows={payExtra.yearRows.map((row) => ({
              id: String(row.month),
              label: monthLabel(row.month, today),
              figure: formatWholePounds(row.scenario),
              spoken: `${payExtra.showBaseline ? PAY_EXTRA.withExtra : PAY_EXTRA.debtRemaining} ${formatWholePounds(row.scenario)}`,
              detail: payExtra.showBaseline
                ? {
                    label: PAY_EXTRA.minimumOnly,
                    figure:
                      row.minimum === null
                        ? PAY_EXTRA.notPaidOffCell
                        : formatWholePounds(row.minimum),
                  }
                : undefined,
            }))}
            testID={`${testID}-table`}
          />
        </CollapsibleDrawer>
      </View>
    </>
  );
  return <SimulatorSplitLayout controls={controls} results={results} testID={testID} />;
}

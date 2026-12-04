import {
  canAddDebt,
  canRemoveDebt,
  debtRowAmount,
  debtRowRate,
  newDebtRow,
} from "@flump/finance-engine/calculators";
import type { DebtMethodsRow } from "@flump/finance-engine/calculators";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { DEBT_METHODS, debtLegend, editDebtLabel, removeDebtLabel } from "../../copy/calculators";
import { useTheme } from "../../theme/ThemeProvider";
import { Button } from "../Button";
import { CurrencyInput } from "../CurrencyInput";
import { FormField } from "../FormField";
import { PercentInput } from "../PercentInput";
import { Text } from "../Text";
import { createStyles } from "./DebtRowsEditor.styles";

export interface DebtRowsEditorProps {
  /** The debts as typed: an empty field is null, never 0 on screen. */
  rows: ReadonlyArray<DebtMethodsRow>;
  /** Called with the whole list after a debt is changed, added or removed. */
  onRowsChange: (rows: Array<DebtMethodsRow>) => void;
  /** Defaults to "debt-rows". */
  testID?: string;
}

/** An id no listed debt has: `d3`, `d4` and so on. */
function freshId(rows: ReadonlyArray<DebtMethodsRow>, next: { current: number }): string {
  const taken = new Set(rows.map((row) => row.id));
  let id = `d${next.current++}`;
  while (taken.has(id)) {
    id = `d${next.current++}`;
  }
  return id;
}

/**
 * The debt methods tool's debts (E12 S14), as web's `DebtSnowballCalculator` rows: up to six
 * debts, each with its balance, and its rate and minimum behind Edit; Remove while more than one
 * is listed; "Add a debt" while fewer than six are. A new debt has nothing filled in, so its rate
 * and minimum start open. Every limit and clean-up is the engine's (`debtRowAmount`,
 * `debtRowRate`, `canAddDebt`, `canRemoveDebt`); nothing is saved or sent.
 */
export function DebtRowsEditor({ rows, onRowsChange, testID = "debt-rows" }: DebtRowsEditorProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // All start closed, so about three inputs show (web's P1.7).
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const nextId = useRef(rows.length + 1);

  const update = (id: string, patch: Partial<DebtMethodsRow>) =>
    onRowsChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const toggle = (id: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  const add = () => {
    if (!canAddDebt(rows.length)) {
      return;
    }
    const id = freshId(rows, nextId);
    setOpen((was) => new Set(was).add(id));
    onRowsChange([...rows, newDebtRow(id)]);
  };
  const remove = (id: string) => {
    if (canRemoveDebt(rows.length)) {
      onRowsChange(rows.filter((row) => row.id !== id));
    }
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="label.md">
        {DEBT_METHODS.controlsLabel}
      </Text>
      {rows.map((row, index) => {
        const n = index + 1;
        const isOpen = open.has(row.id);
        const rowId = `${testID}-${row.id}`;
        return (
          <View key={row.id} style={styles.row} testID={rowId}>
            <Text textStyle="body.md" wholeWords testID={`${rowId}-legend`}>
              {debtLegend(n, row.kind)}
            </Text>
            <View style={styles.actions}>
              <Button
                label={DEBT_METHODS.edit}
                accessibilityLabel={editDebtLabel(n)}
                accessibilityState={{ expanded: isOpen }}
                variant="ghost"
                size="sm"
                testID={`${rowId}-edit`}
                onPress={() => toggle(row.id)}
              />
              {canRemoveDebt(rows.length) ? (
                <Button
                  label={DEBT_METHODS.remove}
                  accessibilityLabel={removeDebtLabel(n)}
                  variant="ghost"
                  size="sm"
                  testID={`${rowId}-remove`}
                  onPress={() => remove(row.id)}
                />
              ) : null}
            </View>
            <FormField label={DEBT_METHODS.balance}>
              <CurrencyInput
                value={row.balance}
                onValueChange={(value) => update(row.id, { balance: debtRowAmount(value) })}
                accessibilityLabel={`${debtLegend(n, row.kind)}, ${DEBT_METHODS.balance}`}
                testID={`${rowId}-balance`}
              />
            </FormField>
            {isOpen ? (
              <>
                <FormField label={DEBT_METHODS.minimum}>
                  <CurrencyInput
                    value={row.minimum}
                    onValueChange={(value) => update(row.id, { minimum: debtRowAmount(value) })}
                    accessibilityLabel={`${debtLegend(n, row.kind)}, ${DEBT_METHODS.minimum}`}
                    testID={`${rowId}-minimum`}
                  />
                </FormField>
                <FormField label={DEBT_METHODS.rate}>
                  <PercentInput
                    value={row.apr}
                    decimals={1}
                    onValueChange={(value) => update(row.id, { apr: debtRowRate(value) })}
                    accessibilityLabel={`${debtLegend(n, row.kind)}, ${DEBT_METHODS.rate}`}
                    testID={`${rowId}-rate`}
                  />
                </FormField>
              </>
            ) : null}
          </View>
        );
      })}
      {canAddDebt(rows.length) ? (
        <Button
          label={DEBT_METHODS.add}
          variant="outline"
          size="sm"
          style={styles.add}
          testID={`${testID}-add`}
          onPress={add}
        />
      ) : null}
    </View>
  );
}

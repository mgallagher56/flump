import { DEBT_METHODS, debtLegend, editDebtLabel, removeDebtLabel } from "@flump/copy/calculators";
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
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { PercentInput } from "../PercentInput/PercentInput";
import { Text } from "../Text/Text";
import { cannotRead, unreadableError, withKey } from "../ToolInputs/ToolInputs";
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
 * and minimum start open. Text a field cannot read is not sent: the debt keeps its last readable
 * figure and the field says what to type. Every limit and clean-up is the engine's (`debtRowAmount`,
 * `debtRowRate`, `canAddDebt`, `canRemoveDebt`); nothing is saved or sent.
 */
export function DebtRowsEditor({ rows, onRowsChange, testID = "debt-rows" }: DebtRowsEditorProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // All start closed, so about three inputs show (web's P1.7).
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const nextId = useRef(rows.length + 1);
  // Fields (`<id>-balance`) whose text cannot be read: the row keeps its last readable figure.
  const [unreadable, setUnreadable] = useState<ReadonlySet<string>>(() => new Set());

  const update = (id: string, patch: Partial<DebtMethodsRow>) =>
    onRowsChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  /** A typed figure, sent cleaned when it can be read; otherwise held back and the field says why. */
  const typed =
    (
      id: string,
      field: "balance" | "minimum" | "apr",
      clean: (value: number | null) => number | null,
    ) =>
    (value: number | null, text: string) => {
      const unread = cannotRead(value, text);
      setUnreadable((was) => withKey(was, `${id}-${field}`, unread));
      if (!unread) {
        update(id, { [field]: clean(value) });
      }
    };
  const errorFor = (id: string, field: "balance" | "minimum" | "apr") =>
    unreadable.has(`${id}-${field}`)
      ? unreadableError(field === "apr" ? "percent" : "money", 1)
      : null;
  /** Forgets a debt's unread fields: a closed or removed field shows its last readable figure. */
  const forget = (id: string, fields: ReadonlyArray<string>) =>
    setUnreadable((was) =>
      fields.reduce((set, field) => withKey(set, `${id}-${field}`, false), was),
    );
  const toggle = (id: string) => {
    if (open.has(id)) {
      forget(id, ["minimum", "apr"]);
    }
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };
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
      forget(id, ["balance", "minimum", "apr"]);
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
                flush="start"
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
            <FormField label={DEBT_METHODS.balance} error={errorFor(row.id, "balance")}>
              <CurrencyInput
                value={row.balance}
                onValueChange={typed(row.id, "balance", debtRowAmount)}
                accessibilityLabel={`${debtLegend(n, row.kind)}, ${DEBT_METHODS.balance}`}
                testID={`${rowId}-balance`}
              />
            </FormField>
            {isOpen ? (
              <>
                <FormField label={DEBT_METHODS.minimum} error={errorFor(row.id, "minimum")}>
                  <CurrencyInput
                    value={row.minimum}
                    onValueChange={typed(row.id, "minimum", debtRowAmount)}
                    accessibilityLabel={`${debtLegend(n, row.kind)}, ${DEBT_METHODS.minimum}`}
                    testID={`${rowId}-minimum`}
                  />
                </FormField>
                <FormField label={DEBT_METHODS.rate} error={errorFor(row.id, "apr")}>
                  <PercentInput
                    value={row.apr}
                    decimals={1}
                    onValueChange={typed(row.id, "apr", debtRowRate)}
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
          icon="plus"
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

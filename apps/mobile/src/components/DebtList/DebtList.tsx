import { type Ref, useMemo } from "react";
import { View } from "react-native";
import { editDebt, LIST } from "../../copy/debt";
import { useTheme } from "../../theme/ThemeProvider";
import { AccountRow } from "../AccountRow";
import { Card } from "../Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer";
import { IconTile } from "../IconTile";
import { Text, type TextRef } from "../Text";
import { createStyles, VISIBLE_ROWS } from "./DebtList.styles";

/** One debt as the list shows it: the engine's amount owed (positive) and its detail in words. */
export interface DebtListRow {
  id: string;
  name: string;
  /** "Credit card · Rate not added". */
  detail: string;
  /** The amount owed, a positive figure (the engine's). */
  balance: number;
}

export interface DebtListProps {
  debts: readonly DebtListRow[];
  /** Opens a debt's edit form (S8's account form, delete inside it). Left out offline. */
  onEdit?: (id: string) => void;
  /** The "Your debts" heading, for the what-if's "Update your details" to move focus to. */
  headingRef?: Ref<TextRef>;
  /** Defaults to "debt-list". */
  testID?: string;
}

/**
 * "Your debts", as web's `DebtAccountsList` (E12 S11): the heading with the apricot debt tile, its
 * one sentence, then one row a debt with its type and the amount owed as a positive figure in the
 * ordinary text colour. Each row is the one control that opens the debt's edit form; past eight
 * rows the rest sit behind "Show all debts". Offline the rows are read-only.
 */
export function DebtList({ debts, onEdit, headingRef, testID = "debt-list" }: DebtListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const row = (debt: DebtListRow) => (
    <AccountRow
      key={debt.id}
      name={debt.name}
      typeLine={debt.detail}
      balance={debt.balance}
      tile={{ name: "trending-down", tone: "apricot" }}
      onPress={onEdit ? () => onEdit(debt.id) : undefined}
      // Web's edit button is named "Edit Credit card"; the row is that control here.
      accessibilityHint={onEdit ? editDebt(debt.name) : undefined}
      testID={`${testID}-row-${debt.id}`}
    />
  );
  const visible = debts.slice(0, VISIBLE_ROWS);
  const rest = debts.slice(VISIBLE_ROWS);
  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.header}>
        <IconTile name="trending-down" tone="apricot" testID={`${testID}-tile`} />
        <View style={styles.headerText}>
          <Text ref={headingRef} accessibilityRole="header" textStyle="heading.sm">
            {LIST.title}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {LIST.description}
          </Text>
        </View>
      </View>
      <Card variant="glass" padding="none">
        {visible.map(row)}
        {rest.length > 0 ? (
          <CollapsibleDrawer
            label={LIST.showAll}
            openLabel={LIST.hideRest}
            testID={`${testID}-more`}
          >
            {rest.map(row)}
          </CollapsibleDrawer>
        ) : null}
      </Card>
    </View>
  );
}

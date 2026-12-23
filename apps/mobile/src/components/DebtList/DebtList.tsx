import { editDebt, LIST, viewAccount } from "@flump/copy/debt";
import { useMemo } from "react";
import type { Ref } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountRow } from "../AccountRow/AccountRow";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import type { TextRef } from "../Text/Text";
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
  debts: ReadonlyArray<DebtListRow>;
  /** Opens a debt's edit form (S8's account form, delete inside it). Left out offline. */
  onEdit?: (id: string) => void;
  /** The "Your debts" heading, for the what-if's "Update your details" to move focus to. */
  headingRef?: Ref<TextRef>;
  /**
   * Current accounts below zero, after the debts (web's read-only rows): each opens its account,
   * never the debt form. Their amount is in the total above; they are not in the payoff plan.
   */
  overdrawn?: ReadonlyArray<DebtListRow>;
  /** Opens an overdrawn current account's page. */
  onOpenAccount?: (id: string) => void;
  /** Defaults to "debt-list". */
  testID?: string;
}

/**
 * "Your debts", as web's `DebtAccountsList` (E12 S11): the heading with the apricot CreditCard tile,
 * its one sentence, then one row a debt with its type and the amount owed as a positive figure in the
 * ordinary text colour. Each row is the one control that opens the debt's edit form; past eight
 * rows the rest sit behind "Show all debts". Offline the rows are read-only.
 */
export function DebtList({
  debts,
  onEdit,
  overdrawn = [],
  onOpenAccount,
  headingRef,
  testID = "debt-list",
}: DebtListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const row = (debt: DebtListRow) => (
    <AccountRow
      key={debt.id}
      name={debt.name}
      typeLine={debt.detail}
      balance={debt.balance}
      onPress={onEdit ? () => onEdit(debt.id) : undefined}
      // Read out as "Edit Credit card": the row opens the edit form here; web's opens the account's page.
      accessibilityHint={onEdit ? editDebt(debt.name) : undefined}
      testID={`${testID}-row-${debt.id}`}
    />
  );
  const overdrawnRow = (account: DebtListRow) => (
    <AccountRow
      key={account.id}
      name={account.name}
      typeLine={account.detail}
      balance={account.balance}
      onPress={onOpenAccount ? () => onOpenAccount(account.id) : undefined}
      accessibilityHint={onOpenAccount ? viewAccount(account.name) : undefined}
      testID={`${testID}-overdrawn-${account.id}`}
    />
  );
  // The overdrawn rows follow the debts inside the same cap of eight: past it, both go in the drawer.
  const visible = debts.slice(0, VISIBLE_ROWS);
  const rest = debts.slice(VISIBLE_ROWS);
  const overdrawnSlots = Math.max(0, VISIBLE_ROWS - debts.length);
  const visibleOverdrawn = overdrawn.slice(0, overdrawnSlots);
  const restOverdrawn = overdrawn.slice(overdrawnSlots);
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={LIST.title}
        description={LIST.description}
        tile={{ name: "credit-card", tone: "apricot" }}
        headingRef={headingRef}
        testID={`${testID}-header`}
      />
      <Card variant="glass" padding="none">
        {visible.map(row)}
        {visibleOverdrawn.map(overdrawnRow)}
        {rest.length + restOverdrawn.length > 0 ? (
          <CollapsibleDrawer
            inset
            label={LIST.showAll}
            openLabel={LIST.hideRest}
            testID={`${testID}-more`}
          >
            {rest.map(row)}
            {restOverdrawn.map(overdrawnRow)}
          </CollapsibleDrawer>
        ) : null}
      </Card>
    </View>
  );
}

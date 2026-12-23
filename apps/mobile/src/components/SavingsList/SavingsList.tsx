import { editAccount, LIST } from "@flump/copy/savings";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountRow } from "../AccountRow/AccountRow";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { createStyles, VISIBLE_ROWS } from "./SavingsList.styles";

/** One savings or investment account as the list shows it. */
export interface SavingsListRow {
  id: string;
  name: string;
  /** "Cash ISA", "Investment" or "Savings" (web's `typeLabel`). */
  kind: string;
  /** The balance at the person's share, in whole pounds (the engine's `savingsRowBalance`). */
  balance: number;
}

export interface SavingsListProps {
  accounts: ReadonlyArray<SavingsListRow>;
  /** Opens the account's edit form (S8's account form, delete inside it). Left out offline. */
  onEdit?: (id: string) => void;
  /** Defaults to "savings-list". */
  testID?: string;
}

/**
 * "Your accounts", as web's `SavingsAccountsList` (E12 S12): the heading with the sage PiggyBank
 * tile, its one sentence, then one row an account with its balance. The kind shows only when the
 * list mixes kinds, as web's. Each row is the one control that opens the account's edit form; past
 * eight rows the rest sit behind "Show all". Offline the rows are read-only.
 */
export function SavingsList({ accounts, onEdit, testID = "savings-list" }: SavingsListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The kind only tells rows apart when the list mixes savings and investments.
  const showKinds = new Set(accounts.map((a) => a.kind)).size > 1;
  const row = (account: SavingsListRow) => (
    <AccountRow
      key={account.id}
      name={account.name}
      typeLine={showKinds ? account.kind : null}
      balance={account.balance}
      onPress={onEdit ? () => onEdit(account.id) : undefined}
      // Read out as "Edit Cash ISA": the row opens the edit form here; web's opens the account's page.
      accessibilityHint={onEdit ? editAccount(account.name) : undefined}
      testID={`${testID}-row-${account.id}`}
    />
  );
  const visible = accounts.slice(0, VISIBLE_ROWS);
  const rest = accounts.slice(VISIBLE_ROWS);
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={LIST.title}
        description={LIST.description}
        tile={{ name: "piggy-bank", tone: "sage" }}
        testID={`${testID}-header`}
      />
      <Card variant="glass" padding="none">
        {visible.map(row)}
        {rest.length > 0 ? (
          <CollapsibleDrawer
            inset
            label={LIST.showAll}
            openLabel={LIST.showFewer}
            testID={`${testID}-more`}
          >
            {rest.map(row)}
          </CollapsibleDrawer>
        ) : null}
      </Card>
    </View>
  );
}

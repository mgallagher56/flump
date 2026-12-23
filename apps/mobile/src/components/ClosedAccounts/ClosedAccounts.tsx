import { CLOSE_ACCOUNT } from "@flump/copy/accountForms";
import { useMemo } from "react";
import { View } from "react-native";
import type { ClosedAccountRow } from "../../features/accounts/accountsModel";
import { accountTypeTile, HISTORY_TILE } from "../../features/accounts/accountTiles";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountRow } from "../AccountRow/AccountRow";
import { Card } from "../Card/Card";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { createStyles } from "./ClosedAccounts.styles";

export interface ClosedAccountsProps {
  accounts: ReadonlyArray<ClosedAccountRow>;
  /** Opens the account's page, where its past months are and it can be opened again. */
  onOpenAccount: (id: string) => void;
}

/**
 * The accounts the person closed, under the open ones, as web's `ClosedAccounts`: shut to how many
 * there are, each with the day it closed and no figure, since all of them are £0. Nothing with none
 * closed.
 */
export function ClosedAccounts({ accounts, onOpenAccount }: ClosedAccountsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (accounts.length === 0) {
    return null;
  }
  return (
    <CollapsibleSection
      title={CLOSE_ACCOUNT.listTitle}
      description={CLOSE_ACCOUNT.listDescription}
      summary={CLOSE_ACCOUNT.listSummary(accounts.length)}
      tile={HISTORY_TILE}
      persistKey="accounts.closed"
      testID="accounts-closed"
    >
      <Card variant="glass" padding="none">
        <View style={styles.rows}>
          {accounts.map((account, index) => (
            <View key={account.id} style={index === 0 ? null : styles.divided}>
              <AccountRow
                name={account.name}
                typeLine={CLOSE_ACCOUNT.rowDetail(account.closedOn)}
                tile={accountTypeTile(account.type)}
                balance={undefined}
                showBalance={false}
                chevron={false}
                testID={`closed-account-row-${account.id}`}
                onPress={() => onOpenAccount(account.id)}
              />
            </View>
          ))}
        </View>
      </Card>
    </CollapsibleSection>
  );
}

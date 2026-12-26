import { CLOSE_ACCOUNT } from "@flump/copy/accountForms";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import type { AccountWriteResult } from "../../data/accountWrites";
import type { ClosedAccountRow } from "../../features/accounts/accountsModel";
import { accountTypeTile, HISTORY_TILE } from "../../features/accounts/accountTiles";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { AccountRow } from "../AccountRow/AccountRow";
import { linkInset } from "../AccountRow/AccountRow.styles";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { closeFailedWords } from "../CloseAccount/CloseAccount";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { createStyles } from "./ClosedAccounts.styles";

export interface ClosedAccountsProps {
  accounts: ReadonlyArray<ClosedAccountRow>;
  /** Opens the account's page, where its past months are. */
  onOpenAccount: (id: string) => void;
  /**
   * Opens the account again. Never rejects. The page says when it is done, as its row goes from
   * here. Left out with no connection, where no row offers it: it is never kept to send later.
   */
  onReopen?: (account: ClosedAccountRow) => Promise<AccountWriteResult>;
  /**
   * The accounts with a change still waiting on this phone. It is sent first, as on the account's
   * page: reopening would make it out of date.
   */
  waiting?: ReadonlySet<string>;
}

/**
 * The accounts the person closed, under the open ones, as web's `ClosedAccounts`: shut to how many
 * there are, each with the day it closed and no figure, since all of them are £0, and one button
 * that opens it again (owner, 25 December 2026). Nothing with none closed.
 */
export function ClosedAccounts({
  accounts,
  onOpenAccount,
  onReopen,
  waiting,
}: ClosedAccountsProps) {
  const theme = useTheme();
  const stacked = useLargeText();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [reopening, setReopening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (accounts.length === 0) {
    return null;
  }
  const reopen = async (account: ClosedAccountRow) => {
    if (!onReopen || reopening) {
      return;
    }
    setReopening(account.id);
    setError(null);
    const result = await onReopen(account);
    setReopening(null);
    setError(closeFailedWords(result));
  };
  return (
    <CollapsibleSection
      title={CLOSE_ACCOUNT.listTitle}
      description={CLOSE_ACCOUNT.listDescription}
      summary={CLOSE_ACCOUNT.listSummary(accounts.length)}
      tile={HISTORY_TILE}
      persistKey="accounts.closed"
      testID="accounts-closed"
    >
      {error ? <InlineAlert message={error} testID="accounts-closed-error" /> : null}
      <Card variant="glass" padding="none">
        <View style={styles.rows}>
          {accounts.map((account, index) => (
            <View
              key={account.id}
              style={[stacked ? null : styles.beside, index === 0 ? null : styles.divided]}
            >
              <View key={stacked ? "stacked" : "beside"} style={stacked ? null : styles.row}>
                <AccountRow
                  name={account.name}
                  typeLine={CLOSE_ACCOUNT.rowDetail(account.closedOn)}
                  note={waiting?.has(account.id) ? OFFLINE_EDITS.notSent : null}
                  tile={accountTypeTile(account.type)}
                  balance={undefined}
                  showBalance={false}
                  chevron={false}
                  testID={`closed-account-row-${account.id}`}
                  onPress={() => onOpenAccount(account.id)}
                />
              </View>
              {onReopen && !waiting?.has(account.id) ? (
                <Button
                  label={CLOSE_ACCOUNT.rowReopen}
                  accessibilityLabel={CLOSE_ACCOUNT.rowReopenName(account.name)}
                  variant="outline"
                  size="sm"
                  pending={reopening === account.id}
                  style={
                    stacked
                      ? [styles.under, { marginLeft: linkInset(theme.spacing, textScale) }]
                      : styles.end
                  }
                  testID={`closed-account-reopen-${account.id}`}
                  onPress={() => void reopen(account)}
                />
              ) : null}
            </View>
          ))}
        </View>
      </Card>
    </CollapsibleSection>
  );
}

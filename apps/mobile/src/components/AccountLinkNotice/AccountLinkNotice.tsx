import { ACCOUNT_LINK, accountLinkNote } from "@flump/copy/budget";
import type { BudgetAccountLinkOffer } from "@flump/finance-engine/budget";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { formatWholePounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./AccountLinkNotice.styles";

export interface AccountLinkNoticeProps {
  /** An entry that matches one account's monthly saving or payment (the engine's offer). */
  offer: Pick<BudgetAccountLinkOffer, "rowId" | "rowName" | "accountName" | "monthly" | "link">;
  /** Links the entry to the account. Resolves once it is saved, or was not. */
  onLink: () => Promise<void>;
  /** Keeps the entry as typed: the note goes for this visit, and nothing is saved. */
  onKeep: () => void;
  /** Defaults to "account-link". */
  testID?: string;
}

/**
 * Web's `AccountLinkNotice`: an entry that repeats an account's monthly amount goes stale when the
 * account changes, so its row offers to link the two. Nothing is linked unless the person presses.
 */
export function AccountLinkNotice({
  offer,
  onLink,
  onKeep,
  testID = "account-link",
}: AccountLinkNoticeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [linking, setLinking] = useState(false);
  const inFlight = useRef(false);
  const link = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setLinking(true);
    try {
      await onLink();
    } finally {
      inFlight.current = false;
      setLinking(false);
    }
  };
  return (
    <View style={styles.base} testID={`${testID}-${offer.rowId}`}>
      <View style={styles.words}>
        <Text textStyle="label.md" wholeWords>
          {offer.rowName}
        </Text>
        <Text textStyle="body.sm" color="secondary" tabular>
          {accountLinkNote(offer).join(formatWholePounds(offer.monthly))}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={ACCOUNT_LINK.link(offer.accountName)}
          variant="outline"
          size="sm"
          pending={linking}
          testID={`${testID}-${offer.rowId}-link`}
          onPress={() => void link()}
        />
        <Button
          label={ACCOUNT_LINK.keep}
          accessibilityLabel={`${ACCOUNT_LINK.keep}, ${offer.rowName}`}
          variant="ghost"
          size="sm"
          disabled={linking}
          testID={`${testID}-${offer.rowId}-keep`}
          onPress={onKeep}
        />
      </View>
    </View>
  );
}

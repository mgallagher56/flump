import { ACCOUNT_FORM, CLOSE_ACCOUNT, saveFailedMessage } from "@flump/copy/accountForms";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { AccountWriteResult } from "../../data/accountWrites";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./CloseAccount.styles";

export interface CloseAccountProps {
  accountName: string;
  /** The day it was closed, "YYYY-MM-DD"; null while it is open. */
  closedOn: string | null;
  /** The person shares it with their household, so the question says that closing ends that. */
  sharedWithHousehold?: boolean;
  /** False with no connection, where neither button shows: closing is never kept to send later. */
  offered?: boolean;
  /**
   * Closes the account (true) or opens it again (false). Never rejects. The page says when it is
   * done, as this control moves on it.
   */
  onSetClosed: (closed: boolean) => Promise<AccountWriteResult>;
  testID?: string;
}

/** What went wrong with closing an account or opening it again, or null when it landed. */
export function closeFailedWords(result: AccountWriteResult): string | null {
  switch (result.status) {
    case "saved":
    case "kept":
      return null;
    case "conflict":
      return ACCOUNT_FORM.conflict;
    case "failed":
      return saveFailedMessage(result.kind);
    case "invalid":
      return saveFailedMessage("client");
  }
}

/**
 * Closes an account the person no longer has, keeping its past months, as web's `CloseAccount`
 * (owner, 22 Dec 2026). An open account shows the button, whose question says what changes: today's
 * balance and any linked budget line go to £0. A closed one says when it closed and can be opened
 * again, which asks nothing.
 */
export function CloseAccount({
  accountName,
  closedOn,
  sharedWithHousehold = false,
  offered = true,
  onSetClosed,
  testID = "account-close",
}: CloseAccountProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (closed: boolean) => {
    setAsking(false);
    // Confirmed after the connection drops, it closes and sends nothing.
    if (pending || !offered) {
      return;
    }
    setPending(true);
    setError(null);
    const result = await onSetClosed(closed);
    setPending(false);
    setError(closeFailedWords(result));
  };

  if (!closedOn && !offered) {
    return null;
  }
  const resting = closedOn ? CLOSE_ACCOUNT.reopen : CLOSE_ACCOUNT.open;
  const busy = closedOn ? CLOSE_ACCOUNT.reopening : CLOSE_ACCOUNT.closing;
  return (
    <View style={styles.base} testID={testID}>
      {closedOn ? (
        <Text tabular testID={`${testID}-line`}>
          {CLOSE_ACCOUNT.closedLine(closedOn)}
        </Text>
      ) : null}
      {offered ? (
        <Button
          label={pending ? busy : resting}
          variant="outline"
          size="sm"
          pending={pending}
          style={styles.action}
          testID={`${testID}-button`}
          onPress={() => {
            setError(null);
            if (closedOn) {
              void send(false);
            } else {
              setAsking(true);
            }
          }}
        />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <ConfirmDialog
        visible={asking}
        title={CLOSE_ACCOUNT.title(accountName)}
        message={sharedWithHousehold ? CLOSE_ACCOUNT.sharedConsequence : CLOSE_ACCOUNT.consequence}
        confirmLabel={CLOSE_ACCOUNT.confirm}
        // It can be reopened, so not the red of a delete.
        tone="default"
        onConfirm={() => void send(true)}
        onCancel={() => setAsking(false)}
      />
    </View>
  );
}

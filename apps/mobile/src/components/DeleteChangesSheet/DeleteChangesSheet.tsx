import { firstOf } from "@flump/finance-engine/imports";
import type { ChangeRow } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import {
  andMore,
  DELETE_CONFIRM_LABEL,
  DELETE_DIALOG_UNDO,
  deleteDialogAccountsLine,
  deleteDialogLead,
  deleteDialogTitle,
  REVIEW,
  UNTITLED,
} from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { WarningSheet } from "../WarningSheet/WarningSheet";
import { createStyles } from "./DeleteChangesSheet.styles";

/** The warning lists this many titles, then a count of the rest (web's `MAX_LISTED_DELETES`). */
const MAX_LISTED_DELETES = 10;

export interface DeleteChangesSheetProps {
  visible: boolean;
  /** The records the save deletes. */
  deletes: ReadonlyArray<Pick<ChangeRow, "ref" | "kind" | "title">>;
  /** Commits with `confirmDeletes: true`. Only this sheet's confirm calls it. */
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  error?: string | null;
  /** iOS only: called once the sheet has finished closing (`WarningSheet`). */
  onDismiss?: () => void;
  /** Defaults to "delete-changes-sheet". */
  testID?: string;
}

/**
 * The warning before a change set that deletes records is saved, as web's `DeleteChangesDialog`
 * in the same words. It names the ticked deletes (their titles as plain text, the first ten and a
 * count of the rest), says deleting an account also deletes its history and goals, and says the
 * whole change can be undone for 30 days.
 */
export function DeleteChangesSheet({
  visible,
  deletes,
  onConfirm,
  onCancel,
  pending = false,
  error = null,
  onDismiss,
  testID = "delete-changes-sheet",
}: DeleteChangesSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const n = deletes.length;
  const kinds = [...new Set(deletes.map((d) => d.kind))];
  const accounts = deletes.filter((d) => d.kind === "account").length;
  const { shown, more } = firstOf(deletes, MAX_LISTED_DELETES);
  return (
    <WarningSheet
      visible={visible}
      title={deleteDialogTitle(n, kinds)}
      confirmLabel={DELETE_CONFIRM_LABEL}
      pendingLabel={REVIEW.saving}
      pending={pending}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
      onDismiss={onDismiss}
      testID={testID}
    >
      <Text>{deleteDialogLead(n)}</Text>
      <View style={styles.titles} testID={`${testID}-list`}>
        {shown.map((d) => (
          <Text key={d.ref} style={styles.title}>
            {d.title.trim() === "" ? UNTITLED : d.title}
          </Text>
        ))}
        {more > 0 ? <Text color="secondary">{andMore(more)}</Text> : null}
      </View>
      {accounts > 0 ? <Text>{deleteDialogAccountsLine(accounts)}</Text> : null}
      <Text>{DELETE_DIALOG_UNDO}</Text>
    </WarningSheet>
  );
}

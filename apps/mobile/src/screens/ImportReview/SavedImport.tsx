import { reviewSavedSentence, SAVED_IMPORT } from "@flump/copy/importReview";
import { backToDraftLines } from "@flump/copy/imports";
import { canUndoChanges, partsOf, undoDeadline } from "@flump/finance-engine/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { DataList } from "../../components/DataList/DataList";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import {
  CHANGES_REVERT_ERROR,
  CHANGES_SAVED_TITLE,
  CHANGES_UNDO_CONFIRM,
  CHANGES_UNDO_LABEL,
  CHANGES_UNDO_TITLE,
  CHANGES_UNDONE_TITLE,
  changesUndoneSentence,
  formatDate,
  REVERT_ERROR,
  REVIEW,
  UNDO_CONFIRM,
  UNDO_EXPIRED_LINE,
  undoneSentence,
} from "../../copy/imports";
import type { ImportActions } from "../../data/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ImportReview.styles";
import { REVIEW_EDGES, ReviewHeading, useAnnounceAfterAction } from "./ReviewParts";

export interface SavedImportProps {
  batch: ImportBatch;
  revert: ImportActions["revert"];
  /** The person saved it just now, so the outcome is read out. */
  acted: boolean;
  onOpenHistory: () => void;
  /** Opens the next import waiting for review; left out when there is none. */
  onOpenNext?: () => void;
  now?: Date;
}

const IMPORT_WORDS = {
  saved: REVIEW.saved,
  undone: REVIEW.undone,
  undo: REVIEW.undo,
  undoTitle: REVIEW.undoTitle,
  undoBody: UNDO_CONFIRM,
  undoError: REVERT_ERROR,
};
const CHANGES_WORDS = {
  saved: CHANGES_SAVED_TITLE,
  undone: CHANGES_UNDONE_TITLE,
  undo: CHANGES_UNDO_LABEL,
  undoTitle: CHANGES_UNDO_TITLE,
  undoBody: CHANGES_UNDO_CONFIRM,
  undoError: CHANGES_REVERT_ERROR,
};

const JOINED_WORDS = { ...IMPORT_WORDS, undoBody: SAVED_IMPORT.undoAll };

function outcome(batch: ImportBatch, hasOnlyChanges: boolean): string {
  if (batch.status === "reverted" && batch.revert) {
    return hasOnlyChanges ? changesUndoneSentence(batch.revert) : undoneSentence(batch.revert);
  }
  return reviewSavedSentence(batch);
}

function facts(batch: ImportBatch, undoUntil: Date | null) {
  const { holds, committedAt, revertedAt } = batch;
  const isUndone = batch.status === "reverted";
  const more = holds ? holds.accountCount - holds.accounts.length : 0;
  const names = holds ? [...holds.accounts, ...(more > 0 ? [`${more} more`] : [])] : [];
  return [
    committedAt
      ? { id: "saved", label: SAVED_IMPORT.saved, figure: formatDate(committedAt) }
      : null,
    isUndone && revertedAt
      ? { id: "undone", label: SAVED_IMPORT.undone, figure: formatDate(revertedAt) }
      : null,
    holds ? { id: "accounts", label: SAVED_IMPORT.accounts, figure: names.join(", ") } : null,
    holds
      ? {
          id: "months",
          label: SAVED_IMPORT.months,
          figure: SAVED_IMPORT.monthRange(holds.from, holds.to),
        }
      : null,
    !isUndone && undoUntil
      ? {
          id: "undo-until",
          label: SAVED_IMPORT.undoUntil,
          figure: formatDate(undoUntil.toISOString()),
        }
      : null,
  ].filter((item) => item !== null);
}

/** What a saved or undone import did, how long it can be undone for, and where to go next. */
export function SavedImport({
  batch,
  revert,
  acted,
  onOpenHistory,
  onOpenNext,
  now,
}: SavedImportProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undone, setUndone] = useState(false);
  const parts = partsOf(batch);
  const hasChanges = parts.includes("changes");
  const hasAccounts = parts.includes("accounts");
  const isUndone = batch.status === "reverted";
  const words = hasAccounts ? (hasChanges ? JOINED_WORDS : IMPORT_WORDS) : CHANGES_WORDS;
  // Only an import that holds changes has a last day to undo it.
  const canUndo = !isUndone && (!hasChanges || canUndoChanges(batch.committedAt, now));
  const undoUntil = hasChanges && canUndo ? undoDeadline(batch.committedAt) : null;
  const sentence = outcome(batch, !hasAccounts);
  useAnnounceAfterAction(sentence, acted || undone);

  const undo = async () => {
    setOpen(false);
    setPending(true);
    setError(null);
    try {
      await revert();
      setUndone(true);
    } catch {
      setError(words.undoError);
    } finally {
      setPending(false);
    }
  };

  return (
    <Screen edges={REVIEW_EDGES} testID="import-review">
      <ReviewHeading title={isUndone ? words.undone : words.saved} batch={batch} />
      <Text accessibilityLiveRegion="polite" testID="import-result">
        {sentence}
      </Text>
      <DataList rows={facts(batch, undoUntil)} testID="import-facts" />
      {error ? <InlineAlert message={error} testID="import-undo-error" /> : null}
      {!isUndone && !canUndo ? (
        <Text color="secondary" testID="import-undo-expired">
          {UNDO_EXPIRED_LINE}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {onOpenNext ? (
          <Button
            label={SAVED_IMPORT.next}
            accessibilityRole="link"
            testID="import-next"
            onPress={onOpenNext}
          />
        ) : null}
        {!hasAccounts || isUndone ? null : (
          <Button
            label={SAVED_IMPORT.history}
            accessibilityRole="link"
            variant={onOpenNext ? "outline" : "primary"}
            testID="import-history"
            onPress={onOpenHistory}
          />
        )}
        {canUndo ? (
          <Button
            label={pending ? REVIEW.undoing : words.undo}
            variant="secondary"
            pending={pending}
            disabled={pending}
            testID="import-undo"
            onPress={() => setOpen(true)}
          />
        ) : null}
      </View>
      <ConfirmDialog
        visible={open}
        title={words.undoTitle}
        message={[words.undoBody, ...backToDraftLines(batch.backToDraft ?? [])].join("\n\n")}
        confirmLabel={words.undo}
        onConfirm={() => void undo()}
        onCancel={() => setOpen(false)}
      />
    </Screen>
  );
}

import {
  canUndoChanges,
  changedSince,
  changePlan,
  changeSections,
  daysLeft,
  initialChangeSelection,
  keepReadyTicks,
  tickedBusinessDetails,
  tickedDeletes,
  tickedRefs,
  ticksAfterArrival,
  toggleChange,
  undoDeadline,
  untickedForRequired,
  usedBy,
} from "@flump/finance-engine/imports";
import type { ChangeAction, ChangeRow, ImportPreview } from "@flump/finance-engine/imports";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Platform, View } from "react-native";
import { BusinessDetailsSheet } from "../../components/BusinessDetailsSheet/BusinessDetailsSheet";
import { Button } from "../../components/Button/Button";
import { ChangeReviewRow } from "../../components/ChangeReviewRow/ChangeReviewRow";
import { CommitBar } from "../../components/CommitBar/CommitBar";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { DeleteChangesSheet } from "../../components/DeleteChangesSheet/DeleteChangesSheet";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import {
  ACTION_HEADING,
  CHANGES_ARRIVED,
  CHANGES_COMMIT_ERROR,
  CHANGES_STILL_ARRIVING,
  DRAFTS_UNTICKED,
  CHANGES_EXPIRED_BODY,
  CHANGES_EXPIRED_TITLE,
  CHANGES_PREVIEW_ERROR,
  CHANGES_REVERT_ERROR,
  CHANGES_SAVED_TITLE,
  CHANGES_TITLE,
  CHANGES_UNDO_CONFIRM,
  CHANGES_UNDO_LABEL,
  CHANGES_UNDO_TITLE,
  CHANGES_UNDONE_TITLE,
  changePlanSentence,
  changesCommitLabel,
  changesDescription,
  changesExpiryLine,
  changesSavedSentence,
  changesUndoneSentence,
  formatDate,
  invalidChangesLine,
  kindLabel,
  REVIEW,
  refusedCommitNotice,
  UNDO_EXPIRED_LINE,
  undoUntilLine,
} from "../../copy/imports";
import { arrivalRefusal, isImportConflict } from "../../data/imports";
import type { CommitConfirmations } from "../../data/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import type { ReviewProps } from "./BalancesReview";
import { createStyles } from "./ImportReview.styles";
import { ReviewHeading, useAnnounceAfterAction } from "./ReviewParts";

type Item =
  | { kind: "intro" }
  | { kind: "notice" }
  | { kind: "section"; changeKind: string }
  | { kind: "group"; changeKind: string; action: ChangeAction }
  | { kind: "change"; row: ChangeRow };

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** How many list items are drawn before the first scroll. */
const INITIAL_ITEMS = 20;

/**
 * The review, commit and undo flow for a change set (adds, edits and deletes an AI connection
 * prepared), as web's `ChangeSetReview`. Nothing is written until the person confirms. A ticked
 * change to the business details goes through the business details warning first, whose confirm
 * alone sends `confirmBusinessDetails`; any ticked delete then goes through the delete warning,
 * whose confirm alone sends `confirmDeletes`. A commit refused because a record changed writes
 * nothing: the review checks the changes again and marks the ones that changed.
 */
export function ChangeSetReview({ batch, initialPreview, actions, now }: ReviewProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [ticked, setTicked] = useState<Set<string>>(() =>
    initialChangeSelection(initialPreview?.changes ?? []),
  );
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKey, setNoticeKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [businessOpen, setBusinessOpen] = useState(false);
  const [businessError, setBusinessError] = useState<string | null>(null);
  // The business details warning was confirmed on the way to the delete warning.
  const [businessConfirmed, setBusinessConfirmed] = useState(false);
  // iOS drops a sheet presented while another is closing: the delete warning waits for it.
  const [deleteQueued, setDeleteQueued] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [acted, setActed] = useState(false);
  const listRef = useRef<FlatList<Item>>(null);

  // After a refused commit, take the page to the notice that says what changed.
  useEffect(() => {
    if (noticeKey > 0) {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
  }, [noticeKey]);

  const changes = useMemo(() => preview?.changes ?? [], [preview]);
  const plan = useMemo(() => changePlan(changes, ticked), [changes, ticked]);
  const deletes = useMemo(() => tickedDeletes(changes, ticked), [changes, ticked]);
  const business = useMemo(() => tickedBusinessDetails(changes, ticked), [changes, ticked]);
  const users = useMemo(() => usedBy(changes), [changes]);

  const items = useMemo<Array<Item>>(() => {
    const list: Array<Item> = [{ kind: "intro" }];
    if (notice || (preview?.totals.errors ?? 0) > 0) {
      list.push({ kind: "notice" });
    }
    for (const section of changeSections(changes)) {
      list.push({ kind: "section", changeKind: section.kind });
      for (const group of section.groups) {
        list.push({ kind: "group", changeKind: section.kind, action: group.action });
        for (const row of group.rows) {
          list.push({ kind: "change", row });
        }
      }
    }
    return list;
  }, [changes, notice, preview]);

  const commit = async (confirm: CommitConfirmations) => {
    setCommitting(true);
    setError(null);
    setDeleteError(null);
    setBusinessError(null);
    setNotice(null);
    try {
      await actions.commitChanges(tickedRefs(changes, ticked), confirm, preview?.version);
      setActed(true);
      setDeleteOpen(false);
      setBusinessOpen(false);
    } catch (error_) {
      const refusal = arrivalRefusal(error_);
      if (!isImportConflict(error_) && refusal !== "import_changed") {
        const message =
          refusal === "import_still_arriving" ? CHANGES_STILL_ARRIVING : CHANGES_COMMIT_ERROR;
        // The error shows in the warning that was confirmed, which stays open.
        if (confirm.deletes) {
          setDeleteError(message);
        } else if (confirm.businessDetails) {
          setBusinessError(message);
        } else {
          setError(message);
        }
        return;
      }
      // Nothing was written. Check every change again and show which ones changed.
      setDeleteOpen(false);
      setBusinessOpen(false);
      try {
        const next = await actions.previewChanges();
        const nextChanges = next.changes ?? [];
        if (refusal === "import_changed") {
          setPreview(next);
          const kept = ticksAfterArrival(changes, nextChanges, ticked);
          const sent = new Set(tickedRefs(changes, ticked));
          setTicked(kept);
          setChanged(changedSince(changes, nextChanges));
          setNotice(
            untickedForRequired(nextChanges, sent, kept).length > 0
              ? `${CHANGES_ARRIVED} ${DRAFTS_UNTICKED}`
              : CHANGES_ARRIVED,
          );
          setNoticeKey((key) => key + 1);
          return;
        }
        const moved = changedSince(changes, nextChanges);
        const sent = new Set(tickedRefs(changes, ticked));
        const kept = keepReadyTicks(nextChanges, ticked);
        // A draft sent without a change its figures now use (requires_change) is no longer
        // ticked: say so, never untick it without a word.
        const unticked = untickedForRequired(nextChanges, sent, kept);
        setPreview(next);
        setTicked(kept);
        setChanged(moved);
        if (moved.size > 0 || unticked.length > 0) {
          setNotice(
            refusedCommitNotice(
              moved.size,
              unticked.map((c) => c.kind),
            ),
          );
          setNoticeKey((key) => key + 1);
        } else {
          setError(CHANGES_COMMIT_ERROR);
        }
      } catch {
        setError(CHANGES_PREVIEW_ERROR);
      }
    } finally {
      setCommitting(false);
    }
  };

  const openDeleteWarning = () => {
    setDeleteError(null);
    setDeleteOpen(true);
  };

  const onSave = () => {
    setBusinessConfirmed(false);
    if (business.length > 0) {
      setBusinessError(null);
      setBusinessOpen(true);
      return;
    }
    if (deletes.length > 0) {
      openDeleteWarning();
      return;
    }
    void commit({});
  };

  // The business details warning comes first; with deletes ticked too, their warning follows.
  const onBusinessConfirm = () => {
    if (deletes.length === 0) {
      void commit({ businessDetails: true });
      return;
    }
    setBusinessOpen(false);
    setBusinessConfirmed(true);
    if (Platform.OS === "ios") {
      setDeleteQueued(true);
    } else {
      openDeleteWarning();
    }
  };

  const onBusinessDismissed = () => {
    if (deleteQueued) {
      setDeleteQueued(false);
      openDeleteWarning();
    }
  };

  const onUndo = async () => {
    setUndoOpen(false);
    setUndoing(true);
    setUndoError(null);
    try {
      await actions.revert();
      setActed(true);
    } catch {
      setUndoError(CHANGES_REVERT_ERROR);
    } finally {
      setUndoing(false);
    }
  };

  const reverted = batch.status === "reverted";
  const counts = batch.counts.changes;
  const saved = counts?.saved ?? 0;
  const skipped = counts?.skipped ?? 0;
  const resultSentence =
    reverted && batch.revert
      ? changesUndoneSentence(batch.revert)
      : changesSavedSentence(saved, skipped);
  useAnnounceAfterAction(resultSentence, acted && (reverted || batch.status === "committed"));

  const expiredView = (
    <Screen edges={EDGES} testID="import-review">
      <ReviewHeading title={CHANGES_TITLE} status={batch.status} />
      <EmptyState
        title={CHANGES_EXPIRED_TITLE}
        description={CHANGES_EXPIRED_BODY}
        testID="import-expired"
      />
    </Screen>
  );

  if (batch.status === "expired") {
    return expiredView;
  }

  if (batch.status === "committed" || batch.status === "reverted") {
    const when = reverted ? batch.revertedAt : batch.committedAt;
    const deadline = undoDeadline(batch.committedAt);
    const canUndo = !reverted && canUndoChanges(batch.committedAt, now);
    return (
      <Screen edges={EDGES} testID="import-review">
        <ReviewHeading
          title={reverted ? CHANGES_UNDONE_TITLE : CHANGES_SAVED_TITLE}
          status={batch.status}
        />
        {when ? (
          <Text color="secondary" testID="import-when">
            {reverted ? REVIEW.undoneOn(formatDate(when)) : REVIEW.savedOn(formatDate(when))}
          </Text>
        ) : null}
        <Text accessibilityLiveRegion="polite" testID="import-result">
          {resultSentence}
        </Text>
        {undoError ? <InlineAlert message={undoError} testID="import-undo-error" /> : null}
        {reverted ? null : canUndo && deadline !== null ? (
          <>
            <Text color="secondary" testID="import-undo-until">
              {undoUntilLine(formatDate(deadline.toISOString()))}
            </Text>
            <View style={styles.actions}>
              <Button
                label={undoing ? REVIEW.undoing : CHANGES_UNDO_LABEL}
                variant="secondary"
                pending={undoing}
                disabled={undoing}
                testID="import-undo"
                onPress={() => setUndoOpen(true)}
              />
            </View>
          </>
        ) : (
          <Text color="secondary" testID="import-undo-expired">
            {UNDO_EXPIRED_LINE}
          </Text>
        )}
        <ConfirmDialog
          visible={undoOpen}
          title={CHANGES_UNDO_TITLE}
          message={CHANGES_UNDO_CONFIRM}
          confirmLabel={CHANGES_UNDO_LABEL}
          onConfirm={() => void onUndo()}
          onCancel={() => setUndoOpen(false)}
        />
      </Screen>
    );
  }

  // Staged and not expired: with no dry run to show, it reads as expired.
  if (!preview) {
    return expiredView;
  }
  const p = preview;
  const writes = plan.add + plan.edit + plan.delete;
  const kinds = [...new Set(changes.map((c) => c.kind))];

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case "intro":
        return (
          <View style={styles.block}>
            <ReviewHeading title={CHANGES_TITLE} status={batch.status} />
            <Text color="secondary" testID="import-description">
              {changesDescription(changes.length, kinds)}
            </Text>
            <Text color="secondary" testID="import-expiry">
              {changesExpiryLine(daysLeft(p.expiresAt, now))}
            </Text>
          </View>
        );
      case "notice":
        return notice ? (
          <InlineAlert tone="info" message={notice} testID="change-conflict" />
        ) : (
          <InlineAlert
            tone="info"
            message={invalidChangesLine(p.totals.errors)}
            testID="import-invalid"
          />
        );
      case "section":
        return (
          <Text accessibilityRole="header" textStyle="heading.md">
            {kindLabel(item.changeKind)}
          </Text>
        );
      case "group":
        return (
          <Text accessibilityRole="header" textStyle="heading.sm" color="secondary">
            {ACTION_HEADING[item.action]}
          </Text>
        );
      case "change":
        return (
          <ChangeReviewRow
            row={item.row}
            ticked={ticked.has(item.row.ref)}
            changed={changed.has(item.row.ref)}
            usedByKinds={users.get(item.row.ref)}
            disabled={committing}
            onToggle={(ref, checked) =>
              setTicked((prev) => toggleChange(changes, prev, ref, checked))
            }
          />
        );
    }
  };

  return (
    <Screen edges={EDGES} scroll={false} testID="import-review">
      <FlatList
        ref={listRef}
        style={styles.list}
        contentContainerStyle={styles.content}
        data={items}
        extraData={[ticked, changed, committing, plan]}
        keyExtractor={(item) =>
          item.kind === "change"
            ? `change:${item.row.ref}`
            : item.kind === "section"
              ? `section:${item.changeKind}`
              : item.kind === "group"
                ? `group:${item.changeKind}:${item.action}`
                : item.kind
        }
        renderItem={renderItem}
        // The head of the review and its first rows fill a tall phone; the rest is drawn as it scrolls in.
        initialNumToRender={INITIAL_ITEMS}
        keyboardShouldPersistTaps="handled"
        testID="import-list"
      />
      {error && !notice ? <InlineAlert message={error} testID="import-error" /> : null}
      <CommitBar
        summary={changePlanSentence(plan)}
        label={changesCommitLabel(writes)}
        pendingLabel={REVIEW.saving}
        pending={committing && !deleteOpen && !businessOpen}
        disabled={committing || writes === 0}
        onCommit={onSave}
      />
      <BusinessDetailsSheet
        visible={businessOpen}
        changes={business}
        pending={committing}
        error={businessError}
        onConfirm={onBusinessConfirm}
        onCancel={() => setBusinessOpen(false)}
        onDismiss={onBusinessDismissed}
      />
      <DeleteChangesSheet
        visible={deleteOpen}
        deletes={deletes}
        pending={committing}
        error={deleteError}
        onConfirm={() => void commit({ deletes: true, businessDetails: businessConfirmed })}
        onCancel={() => setDeleteOpen(false)}
      />
    </Screen>
  );
}

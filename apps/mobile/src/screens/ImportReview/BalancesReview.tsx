import {
  commitPlan,
  daysLeft,
  groupByMonth,
  addsMortgage,
  initialAccountMap,
  isPreviewOf,
  keepOverwriteTicks,
  mapAfterArrival,
  monthRange,
  overwriteKeys,
} from "@flump/finance-engine/imports";
import type {
  AccountMap,
  ExistingAccount,
  ImportBatch,
  ImportPreview,
  PreviewRow,
} from "@flump/finance-engine/imports";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { AccountMappingPanel } from "../../components/AccountMappingPanel/AccountMappingPanel";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CommitBar } from "../../components/CommitBar/CommitBar";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ImportDiffRow } from "../../components/ImportDiffRow/ImportDiffRow";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { formatPounds } from "../../components/Money/Money";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { TickBox } from "../../components/TickBox/TickBox";
import {
  COMMIT_ERROR,
  IMPORT_ARRIVED,
  IMPORT_CHANGED,
  IMPORT_STILL_ARRIVING,
  COMMIT_MORTGAGE_CLOSED,
  commitButtonLabel,
  DIFF,
  EXPIRED_BODY,
  EXPIRED_TITLE,
  expiryLine,
  FLAGGED_HELP,
  formatDate,
  formatMonth,
  invalidRowsLine,
  PHONE,
  PREVIEW_ERROR,
  planSentence,
  REVERT_ERROR,
  REVIEW,
  replaceLabel,
  reviewDescription,
  rowStatusLabel,
  savedSentence,
  UNDO_CONFIRM,
  undoneSentence,
} from "../../copy/imports";
import { arrivalRefusal, isImportAreaClosed } from "../../data/imports";
import type { ImportActions } from "../../data/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ImportReview.styles";
import { ReviewHeading, useAnnounceAfterAction } from "./ReviewParts";

export interface ReviewProps {
  batch: ImportBatch;
  /** The dry run for the suggested account map; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  /** Opens net worth history, where a saved import's balances show. */
  onOpenHistory: () => void;
  now?: Date;
}

type Item =
  | { kind: "intro" }
  | { kind: "invalid" }
  | { kind: "mapping" }
  | { kind: "flaggedHead" }
  | { kind: "flagged"; row: PreviewRow }
  | { kind: "diffHead" }
  | { kind: "month"; month: string }
  | { kind: "row"; row: PreviewRow; month: string };

/**
 * The review, commit and undo flow for a staged accounts and balances import, as web's
 * `BalancesImportReview`. Nothing is written until the person confirms; the commit and the undo run
 * under their own session. Flagged rows (a value already saved in Flump) stay as they are unless
 * ticked. The long list is virtualised, with the save button held under it.
 */
export function BalancesReview({
  batch,
  initialPreview,
  existingAccounts,
  actions,
  onOpenHistory,
  now,
}: ReviewProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [map, setMap] = useState<AccountMap>(() =>
    initialPreview ? initialAccountMap(initialPreview.accounts) : {},
  );
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [acted, setActed] = useState(false);
  const previewRef = useRef(preview);
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  const showPreview = useCallback((shown: ImportPreview, next: ImportPreview) => {
    previewRef.current = next;
    setPreview(next);
    setMap((prev) => mapAfterArrival(next.accounts, prev));
    setTicked((prev) => keepOverwriteTicks(shown.rows, next.rows, prev));
  }, []);

  // Run the dry run again whenever the preview on screen was not worked out with this account map.
  useEffect(() => {
    const shown = previewRef.current;
    if (shown === null || isPreviewOf(shown, map)) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    actionsRef.current
      .preview(map, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) {
          return;
        }
        showPreview(shown, next);
        if (next.version !== shown.version) {
          setError(IMPORT_ARRIVED);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(PREVIEW_ERROR);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [map, showPreview]);

  const isCurrent = preview !== null && isPreviewOf(preview, map);
  const plan = useMemo(
    () => (preview ? commitPlan(preview.rows, ticked) : null),
    [preview, ticked],
  );

  const items = useMemo<Array<Item>>(() => {
    if (!preview) {
      return [];
    }
    const flagged = preview.rows.filter((r) => r.needsTick);
    const list: Array<Item> = [{ kind: "intro" }];
    if (preview.totals.errors > 0) {
      list.push({ kind: "invalid" });
    }
    list.push({ kind: "mapping" });
    if (flagged.length > 0) {
      list.push({ kind: "flaggedHead" }, ...flagged.map((row): Item => ({ kind: "flagged", row })));
    }
    list.push({ kind: "diffHead" });
    for (const group of groupByMonth(preview.rows, preview.accounts)) {
      list.push({ kind: "month", month: group.month });
      for (const row of group.rows) {
        list.push({ kind: "row", row, month: group.month });
      }
    }
    return list;
  }, [preview]);

  const showArrived = async (shown: ImportPreview) => {
    try {
      showPreview(shown, await actions.preview(map));
      setError(IMPORT_CHANGED);
    } catch {
      setError(PREVIEW_ERROR);
    }
  };

  const onCommit = async () => {
    if (!preview) {
      return;
    }
    setCommitting(true);
    setError(null);
    try {
      await actions.commit(map, overwriteKeys(preview.rows, ticked), preview.version);
      setActed(true);
    } catch (error_) {
      const refusal = arrivalRefusal(error_);
      if (refusal === "import_still_arriving") {
        setError(IMPORT_STILL_ARRIVING);
        return;
      }
      if (refusal === "import_changed") {
        await showArrived(preview);
        return;
      }
      setError(
        isImportAreaClosed(error_) && addsMortgage(preview.accounts, map)
          ? COMMIT_MORTGAGE_CLOSED
          : COMMIT_ERROR,
      );
    } finally {
      setCommitting(false);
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
      setUndoError(REVERT_ERROR);
    } finally {
      setUndoing(false);
    }
  };

  const reverted = batch.status === "reverted";
  const resultSentence =
    reverted && batch.revert ? undoneSentence(batch.revert) : savedSentence(batch.counts);
  useAnnounceAfterAction(resultSentence, acted && (reverted || batch.status === "committed"));

  const expiredView = (
    <Screen edges={EDGES} testID="import-review">
      <ReviewHeading title={REVIEW.title} status={batch.status} />
      <EmptyState title={EXPIRED_TITLE} description={EXPIRED_BODY} testID="import-expired" />
    </Screen>
  );

  if (batch.status === "expired") {
    return expiredView;
  }

  if (batch.status === "committed" || batch.status === "reverted") {
    const when = reverted ? batch.revertedAt : batch.committedAt;
    return (
      <Screen edges={EDGES} testID="import-review">
        <ReviewHeading title={reverted ? REVIEW.undone : REVIEW.saved} status={batch.status} />
        {when ? (
          <Text color="secondary" testID="import-when">
            {reverted ? REVIEW.undoneOn(formatDate(when)) : REVIEW.savedOn(formatDate(when))}
          </Text>
        ) : null}
        <Text accessibilityLiveRegion="polite" testID="import-result">
          {resultSentence}
        </Text>
        {undoError ? <InlineAlert message={undoError} testID="import-undo-error" /> : null}
        {reverted ? null : (
          <View style={styles.actions}>
            <Button label={PHONE.viewHistory} testID="import-history" onPress={onOpenHistory} />
            <Button
              label={undoing ? REVIEW.undoing : REVIEW.undo}
              variant="secondary"
              pending={undoing}
              disabled={undoing}
              testID="import-undo"
              onPress={() => setUndoOpen(true)}
            />
          </View>
        )}
        <ConfirmDialog
          visible={undoOpen}
          title={REVIEW.undoTitle}
          message={UNDO_CONFIRM}
          confirmLabel={REVIEW.undo}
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
  const names = new Map(p.accounts.map((a) => [a.ref, a.name]));
  const writes = plan ? plan.new + plan.overwrite : 0;
  const busy = committing || loading;

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case "intro":
        return (
          <View style={styles.block}>
            <ReviewHeading title={REVIEW.title} status={batch.status} />
            <Text color="secondary" testID="import-description">
              {reviewDescription(p.rows.length, p.accounts.length, monthRange(p.rows))}
            </Text>
            <Text color="secondary" testID="import-expiry">
              {expiryLine(daysLeft(p.expiresAt, now))}
            </Text>
          </View>
        );
      case "invalid":
        return (
          <InlineAlert
            tone="info"
            message={invalidRowsLine(p.totals.errors)}
            testID="import-invalid"
          />
        );
      case "mapping":
        return (
          <AccountMappingPanel
            accounts={p.accounts}
            existing={existingAccounts}
            map={map}
            disabled={committing}
            onChange={(ref, id) => {
              setError(null);
              setMap((m) => ({ ...m, [ref]: id }));
            }}
          />
        );
      case "flaggedHead":
        return (
          <Card variant="glass" testID="import-flagged">
            <Text textStyle="body.sm" color="secondary">
              {FLAGGED_HELP}
            </Text>
          </Card>
        );
      case "flagged": {
        const { row } = item;
        const month = formatMonth(row.month);
        const account = names.get(row.ref) ?? row.ref;
        const label = replaceLabel(row, row.prior == null ? null : formatPounds(row.prior));
        return (
          <TickBox
            label={label}
            accessibilityLabel={PHONE.flaggedTickName(label, month, account)}
            hint={DIFF.inTheImportHint(month, account, formatPounds(row.value))}
            checked={ticked.has(row.key)}
            disabled={busy}
            testID={`import-tick-${row.key}`}
            onChange={(checked) =>
              setTicked((prev) => {
                const next = new Set(prev);
                if (checked) {
                  next.add(row.key);
                } else {
                  next.delete(row.key);
                }
                return next;
              })
            }
          />
        );
      }
      case "diffHead":
        return (
          <View style={styles.block}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {DIFF.heading}
            </Text>
            <Text textStyle="body.sm" color="secondary">
              {DIFF.note}
            </Text>
          </View>
        );
      case "month":
        return (
          <Text accessibilityRole="header" textStyle="heading.sm" tabular>
            {formatMonth(item.month)}
          </Text>
        );
      case "row": {
        const { row } = item;
        const flaggedTick = row.needsTick ? ticked.has(row.key) : null;
        return (
          <ImportDiffRow
            month={formatMonth(item.month)}
            account={names.get(row.ref) ?? row.ref}
            value={formatPounds(row.value)}
            prior={row.prior == null ? DIFF.none : formatPounds(row.prior)}
            status={
              flaggedTick === null
                ? rowStatusLabel(row)
                : flaggedTick
                  ? DIFF.willBeSaved
                  : DIFF.skippedUnlessTicked
            }
            tone={
              row.needsTick
                ? flaggedTick
                  ? "warning"
                  : "neutral"
                : row.status === "unchanged"
                  ? "neutral"
                  : "info"
            }
            testID={`import-row-${row.key}`}
          />
        );
      }
    }
  };

  return (
    <Screen edges={EDGES} scroll={false} testID="import-review">
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.content}
        data={items}
        extraData={[ticked, map, busy, plan]}
        keyExtractor={(item) =>
          item.kind === "flagged" || item.kind === "row"
            ? `${item.kind}:${item.row.key}`
            : item.kind === "month"
              ? `month:${item.month}`
              : item.kind
        }
        renderItem={renderItem}
        // The head of the review and its first rows fill a tall phone; the rest is drawn as it scrolls in.
        initialNumToRender={INITIAL_ITEMS}
        keyboardShouldPersistTaps="handled"
        testID="import-list"
      />
      {error ? <InlineAlert message={error} testID="import-error" /> : null}
      <CommitBar
        summary={loading ? REVIEW.updating : plan ? planSentence(plan) : ""}
        label={commitButtonLabel(writes)}
        pendingLabel={REVIEW.saving}
        pending={committing}
        disabled={loading || committing || writes === 0 || !isCurrent}
        onCommit={() => void onCommit()}
      />
    </Screen>
  );
}

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** How many list items are drawn before the first scroll. */
const INITIAL_ITEMS = 20;

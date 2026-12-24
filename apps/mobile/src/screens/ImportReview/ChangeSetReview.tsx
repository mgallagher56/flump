import { ARRIVED, changePlanSentence, REVIEW_TABLE } from "@flump/copy/importReview";
import {
  changedSince,
  changesAfterArrival,
  changePlan,
  daysLeft,
  initialChangeSelection,
  keepReadyTicks,
  reviewSections,
  tickedBusinessDetails,
  tickedDeletes,
  tickedRefs,
  tickState,
  toggleAll,
  toggleChange,
  untickedForRequired,
  usedBy,
} from "@flump/finance-engine/imports";
import type { ChangeRow, ImportPreview, ReviewGroup } from "@flump/finance-engine/imports";
import { useMemo, useRef, useState } from "react";
import { FlatList, Platform, View } from "react-native";
import { BusinessDetailsSheet } from "../../components/BusinessDetailsSheet/BusinessDetailsSheet";
import { ChangeGroupRow } from "../../components/ChangeGroupRow/ChangeGroupRow";
import { ChangeReviewRow } from "../../components/ChangeReviewRow/ChangeReviewRow";
import { CommitBar } from "../../components/CommitBar/CommitBar";
import { DeleteChangesSheet } from "../../components/DeleteChangesSheet/DeleteChangesSheet";
import { DiscardImport } from "../../components/DiscardImport/DiscardImport";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { StillArriving } from "../../components/StillArriving/StillArriving";
import { Text } from "../../components/Text/Text";
import { TickBox } from "../../components/TickBox/TickBox";
import {
  CHANGES_ARRIVED,
  CHANGES_COMMIT_ERROR,
  CHANGES_PREVIEW_ERROR,
  CHANGES_STILL_ARRIVING,
  CHANGES_TITLE,
  changesCommitLabel,
  changesDescription,
  changesExpiryLine,
  DRAFTS_UNTICKED,
  invalidChangesLine,
  kindLabel,
  refusedCommitNotice,
  REVIEW,
} from "../../copy/imports";
import { arrivalRefusal, isImportConflict } from "../../data/imports";
import type { CommitConfirmations } from "../../data/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import type { ReviewProps } from "./BalancesReview";
import { ClosedImport } from "./ClosedImport";
import { createStyles } from "./ImportReview.styles";
import {
  INITIAL_ITEMS,
  NothingToReview,
  REVIEW_EDGES,
  ReviewHeading,
  toggled,
} from "./ReviewParts";
import { SavedImport } from "./SavedImport";

type Item =
  | { kind: "intro" | "arriving" | "notice" | "everything" }
  | { kind: "section"; changeKind: string; rows: ReadonlyArray<ChangeRow>; tickAll: boolean }
  | { kind: "group"; group: ReviewGroup; open: boolean; held: boolean }
  | { kind: "change"; row: ChangeRow; nested: boolean };

/**
 * The review, commit and undo flow for a change set (adds, edits and deletes an AI connection
 * prepared), as web's `ChangeSetReview`: plain new records summed up with every row a press away, any
 * other change a row of its own. Nothing is written until the person confirms. A ticked
 * change to the business details goes through the business details warning first, whose confirm
 * alone sends `confirmBusinessDetails`; any ticked delete then goes through the delete warning,
 * whose confirm alone sends `confirmDeletes`. A commit refused because a record changed writes
 * nothing: the review checks the changes again and marks the ones that changed.
 */
export function ChangeSetReview({
  batch,
  initialPreview,
  actions,
  onOpenHistory,
  onOpenNext,
  now,
}: ReviewProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [ticked, setTicked] = useState<Set<string>>(() =>
    initialChangeSelection(initialPreview?.changes ?? []),
  );
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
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
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [checking, setChecking] = useState(false);
  const [acted, setActed] = useState(false);
  const listRef = useRef<FlatList<Item>>(null);

  /** Says what arrived or changed, at the head of the list, and takes the page there. */
  const say = (words: string) => {
    setNotice(words);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const changes = useMemo(() => preview?.changes ?? [], [preview]);
  const plan = useMemo(() => changePlan(changes, ticked), [changes, ticked]);
  const deletes = useMemo(() => tickedDeletes(changes, ticked), [changes, ticked]);
  const business = useMemo(() => tickedBusinessDetails(changes, ticked), [changes, ticked]);
  const users = useMemo(() => usedBy(changes), [changes]);

  const sections = useMemo(() => reviewSections(changes), [changes]);

  const items = useMemo<Array<Item>>(() => {
    const list: Array<Item> = [{ kind: "intro" }];
    if (preview?.stillArriving === true) {
      list.push({ kind: "arriving" });
    }
    if (notice || (preview?.totals.errors ?? 0) > 0) {
      list.push({ kind: "notice" });
    }
    if (changes.length > 1) {
      list.push({ kind: "everything" });
    }
    for (const { kind, rows, groups, single } of sections) {
      list.push({
        kind: "section",
        changeKind: kind,
        rows,
        tickAll: sections.length > 1 && rows.length > 1,
      });
      for (const group of groups) {
        const held = group.rows.some((r) => changed.has(r.ref));
        const isOpen = held || open.has(group.key);
        list.push({ kind: "group", group, open: isOpen, held });
        if (isOpen) {
          list.push(...group.rows.map((row): Item => ({ kind: "change", row, nested: true })));
        }
      }
      list.push(...single.map((row): Item => ({ kind: "change", row, nested: false })));
    }
    return list;
  }, [changes, sections, notice, preview, open, changed]);

  /** `more` says that rows came; without it, only what changed in Flump meanwhile is news. */
  const showArrived = (next: ImportPreview, more: string | null) => {
    const arrival = changesAfterArrival(changes, next.changes ?? [], ticked);
    setPreview(next);
    setTicked(arrival.ticked);
    setChanged(arrival.changed);
    const news = [
      more,
      more === null && arrival.changed.size > 0 ? ARRIVED.unsaveable : null,
      arrival.hasUntickedDraft ? DRAFTS_UNTICKED : null,
    ].filter((words) => words !== null);
    say(news.join(" ") || (next.stillArriving === true ? ARRIVED.nothing : ARRIVED.everything));
  };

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
          showArrived(next, CHANGES_ARRIVED);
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
          say(
            refusedCommitNotice(
              moved.size,
              unticked.map((c) => c.kind),
            ),
          );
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

  // While the app is still sending: read what is here now, keeping the person's ticks.
  const checkAgain = async () => {
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const next = await actions.previewChanges();
      showArrived(next, next.version === preview?.version ? null : ARRIVED.changes);
    } catch {
      setError(CHANGES_PREVIEW_ERROR);
    } finally {
      setChecking(false);
    }
  };

  const discard = async () => {
    await actions.discard();
    setActed(true);
  };

  if (batch.status === "committed" || batch.status === "reverted") {
    return (
      <SavedImport
        batch={batch}
        revert={actions.revert}
        acted={acted}
        onOpenHistory={onOpenHistory}
        onOpenNext={onOpenNext}
        now={now}
      />
    );
  }

  // Staged and not expired: with no dry run to show, it reads as expired.
  if (batch.status === "expired" || !preview) {
    return <ClosedImport batch={batch} acted={acted} />;
  }
  const p = preview;
  const isArriving = p.stillArriving === true;
  if (changes.length === 0 && !isArriving) {
    return <NothingToReview title={CHANGES_TITLE} batch={batch} onDiscard={discard} />;
  }
  const isBusy = committing || checking;
  const writes = plan.add + plan.edit + plan.delete;
  const kinds = [...new Set(changes.map((c) => c.kind))];
  const toggleRows = (rows: ReadonlyArray<ChangeRow>, checked: boolean) =>
    setTicked((prev) => toggleAll(changes, prev, rows, checked));

  /** One tick for several rows; nothing when it could tick none of them. */
  const tickAll = (label: string, spoken: string, rows: ReadonlyArray<ChangeRow>, id: string) => {
    const state = tickState(rows, ticked);
    return state === "nothing" ? null : (
      <TickBox
        label={label}
        accessibilityLabel={spoken}
        checked={state === "all"}
        mixed={state === "some"}
        disabled={isBusy}
        onChange={() => toggleRows(rows, state !== "all")}
        testID={id}
      />
    );
  };

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case "intro":
        return (
          <View style={styles.block}>
            <ReviewHeading title={CHANGES_TITLE} batch={batch} />
            <Text color="secondary" testID="import-description">
              {changesDescription(changes.length, kinds)}
            </Text>
            <Text color="secondary" testID="import-expiry">
              {changesExpiryLine(daysLeft(p.expiresAt, now))}
            </Text>
          </View>
        );
      case "arriving":
        return <StillArriving checking={checking} onCheck={() => void checkAgain()} />;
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
      case "everything":
        return tickAll(
          REVIEW_TABLE.tickEverything,
          REVIEW_TABLE.tickEverything,
          changes,
          "change-tick-everything",
        );
      case "section": {
        const label = kindLabel(item.changeKind);
        return (
          <View>
            <Text accessibilityRole="header" textStyle="heading.md">
              {label}
            </Text>
            {item.tickAll
              ? tickAll(
                  REVIEW_TABLE.tickAll,
                  `${REVIEW_TABLE.tickAll} in ${label}`,
                  item.rows,
                  `change-tick-kind-${item.changeKind}`,
                )
              : null}
          </View>
        );
      }
      case "group": {
        const { group } = item;
        return (
          <ChangeGroupRow
            group={group}
            ticked={ticked}
            onToggleAll={(checked) => toggleRows(group.rows, checked)}
            open={item.open}
            onToggleOpen={item.held ? undefined : () => setOpen((prev) => toggled(prev, group.key))}
            disabled={isBusy}
          />
        );
      }
      case "change":
        return (
          <ChangeReviewRow
            row={item.row}
            ticked={ticked.has(item.row.ref)}
            changed={changed.has(item.row.ref)}
            usedByKinds={users.get(item.row.ref)}
            nested={item.nested}
            disabled={isBusy}
            onToggle={(ref, checked) =>
              setTicked((prev) => toggleChange(changes, prev, ref, checked))
            }
          />
        );
    }
  };

  return (
    <Screen edges={REVIEW_EDGES} scroll={false} testID="import-review">
      <FlatList
        ref={listRef}
        style={styles.list}
        contentContainerStyle={styles.content}
        data={items}
        extraData={[ticked, changed, isBusy, plan]}
        keyExtractor={(item) =>
          item.kind === "change"
            ? `change:${item.row.ref}`
            : item.kind === "section"
              ? `section:${item.changeKind}`
              : item.kind === "group"
                ? `group:${item.group.key}`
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
        disabled={isBusy || writes === 0 || isArriving}
        onCommit={onSave}
        secondary={<DiscardImport disabled={isBusy} onDiscard={discard} />}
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

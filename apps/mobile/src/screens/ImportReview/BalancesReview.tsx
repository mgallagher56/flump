import {
  ARRIVED,
  IMPORT_ACCOUNTS,
  importPlanSentence,
  importSaveLabel,
} from "@flump/copy/importReview";
import {
  addsMortgage,
  balancesByAccount,
  choicesAfterArrival,
  daysLeft,
  importCommit,
  importPlan,
  INITIAL_CHOICES,
  initialAccountMap,
  isPreviewOf,
  losesReplaceTick,
  isRowSaved,
  mapAfterArrival,
  monthRange,
  toggleRows,
  typedName,
} from "@flump/finance-engine/imports";
import type {
  AccountMap,
  AccountRows,
  ExistingAccount,
  ImportBatch,
  ImportChoices,
  ImportPreview,
  PreviewRow,
} from "@flump/finance-engine/imports";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { CommitBar } from "../../components/CommitBar/CommitBar";
import { DiscardImport } from "../../components/DiscardImport/DiscardImport";
import { ImportAccountRow } from "../../components/ImportAccountRow/ImportAccountRow";
import { ImportMonthRow } from "../../components/ImportMonthRow/ImportMonthRow";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { formatPounds } from "../../components/Money/Money";
import { Screen } from "../../components/Screen/Screen";
import { StillArriving } from "../../components/StillArriving/StillArriving";
import { Text } from "../../components/Text/Text";
import { TickBox } from "../../components/TickBox/TickBox";
import {
  COMMIT_ERROR,
  COMMIT_MORTGAGE_CLOSED,
  expiryLine,
  FLAGGED_HELP,
  formatMonth,
  IMPORT_ARRIVED,
  IMPORT_CHANGED,
  IMPORT_STILL_ARRIVING,
  invalidRowsLine,
  PHONE,
  PREVIEW_ERROR,
  replaceLabel,
  REVIEW,
  reviewDescription,
} from "../../copy/imports";
import { arrivalRefusal, isImportAreaClosed } from "../../data/imports";
import type { ImportActions } from "../../data/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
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

export interface ReviewProps {
  batch: ImportBatch;
  /** The dry run for the suggested account map; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  /** Opens net worth history, where a saved import's balances show. */
  onOpenHistory: () => void;
  /** Opens the next import waiting for review; left out when there is none. */
  onOpenNext?: () => void;
  now?: Date;
}

type Item =
  | { kind: "intro" | "arriving" | "notice" | "invalid" | "flaggedHead" | "accountsHead" }
  | { kind: "flagged"; row: PreviewRow }
  | { kind: "account"; entry: AccountRows }
  | { kind: "month"; row: PreviewRow };

/**
 * The review, commit and undo flow for a staged accounts and balances import, as web's
 * `BalancesImportReview`. Nothing is written until the person confirms; the commit and the undo run
 * under their own session. Each account is one row with its months a press away, and either can be left
 * out. Flagged rows (a value already saved in Flump) stay as they are unless ticked. The long list
 * is virtualised, with the save button held under it.
 */
export function BalancesReview({
  batch,
  initialPreview,
  existingAccounts,
  actions,
  onOpenHistory,
  onOpenNext,
  now,
}: ReviewProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [map, setMap] = useState<AccountMap>(() =>
    initialPreview ? initialAccountMap(initialPreview.accounts) : {},
  );
  const [choices, setChoices] = useState<ImportChoices>(INITIAL_CHOICES);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [acted, setActed] = useState(false);
  const previewRef = useRef(preview);
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  const listRef = useRef<FlatList<Item>>(null);
  /** Says what arrived, at the head of the list, and takes the page there. */
  const say = useCallback((words: string) => {
    setNotice(words);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const showPreview = useCallback((shown: ImportPreview, next: ImportPreview) => {
    previewRef.current = next;
    setPreview(next);
    setMap((prev) => mapAfterArrival(next.accounts, prev));
    setChoices((prev) => choicesAfterArrival(shown.rows, next.rows, prev));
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
          say(IMPORT_ARRIVED);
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
  }, [map, say, showPreview]);

  const isCurrent = preview !== null && isPreviewOf(preview, map);
  const plan = useMemo(
    () => (preview ? importPlan(preview, map, choices) : null),
    [preview, map, choices],
  );

  const flagged = useMemo(() => preview?.rows.filter((r) => r.needsTick) ?? [], [preview]);

  const items = useMemo<Array<Item>>(() => {
    if (!preview) {
      return [];
    }
    const flagged = preview.rows.filter((r) => r.needsTick);
    const list: Array<Item> = [{ kind: "intro" }];
    if (preview.stillArriving === true) {
      list.push({ kind: "arriving" });
    }
    if (notice) {
      list.push({ kind: "notice" });
    }
    if (preview.totals.errors > 0) {
      list.push({ kind: "invalid" });
    }
    if (flagged.length > 0) {
      list.push({ kind: "flaggedHead" }, ...flagged.map((row): Item => ({ kind: "flagged", row })));
    }
    list.push({ kind: "accountsHead" });
    for (const entry of balancesByAccount(preview.accounts, preview.rows)) {
      list.push({ kind: "account", entry });
      if (open.has(entry.account.ref)) {
        list.push(...entry.rows.map((row): Item => ({ kind: "month", row })));
      }
    }
    return list;
  }, [preview, flagged, notice, open]);

  const showArrived = async (shown: ImportPreview) => {
    try {
      showPreview(shown, await actions.preview(map));
      say(IMPORT_CHANGED);
    } catch {
      setError(PREVIEW_ERROR);
    }
  };

  // While the app is still sending: read what is here now, keeping the person's choices.
  const checkAgain = async () => {
    if (!preview) {
      return;
    }
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const next = await actions.preview(map);
      showPreview(preview, next);
      if (next.version !== preview.version) {
        say(IMPORT_ARRIVED);
      } else if (losesReplaceTick(preview.rows, next.rows, choices)) {
        say(ARRIVED.unticked);
      } else {
        say(next.stillArriving === true ? ARRIVED.nothing : ARRIVED.everything);
      }
    } catch {
      setError(PREVIEW_ERROR);
    } finally {
      setChecking(false);
    }
  };

  const discard = async () => {
    await actions.discard();
    setActed(true);
  };

  const onCommit = async () => {
    if (!preview) {
      return;
    }
    setCommitting(true);
    setError(null);
    setNotice(null);
    try {
      await actions.commit(importCommit(preview, map, choices), preview.version);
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
        isImportAreaClosed(error_) &&
          addsMortgage(
            preview.accounts.filter((a) => !choices.leftAccounts.has(a.ref)),
            map,
          )
          ? COMMIT_MORTGAGE_CLOSED
          : COMMIT_ERROR,
      );
    } finally {
      setCommitting(false);
    }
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
  if (batch.status === "expired" || !preview || !plan) {
    return <ClosedImport batch={batch} acted={acted} />;
  }
  const p = preview;
  const isArriving = p.stillArriving === true;
  if (p.accounts.length === 0 && !isArriving) {
    return <NothingToReview title={REVIEW.title} batch={batch} onDiscard={discard} />;
  }
  const names = new Map(
    p.accounts.map((a) => [a.ref, (map[a.ref] ? "" : typedName(choices, a.ref)) || a.name]),
  );
  const busy = committing || loading || checking;
  const canSave = plan.new + plan.overwrite + plan.accounts > 0;
  const flaggedTicked = flagged.filter((r) => isRowSaved(r, choices)).length;
  const toggle = (rows: ReadonlyArray<PreviewRow>, checked: boolean) =>
    setChoices((prev) =>
      toggleRows(
        p.rows,
        prev,
        rows.map((r) => r.key),
        checked,
      ),
    );

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case "intro":
        return (
          <View style={styles.block}>
            <ReviewHeading title={REVIEW.title} batch={batch} />
            <Text color="secondary" testID="import-description">
              {reviewDescription(p.rows.length, p.accounts.length, monthRange(p.rows))}
            </Text>
            <Text color="secondary" testID="import-expiry">
              {expiryLine(daysLeft(p.expiresAt, now))}
            </Text>
          </View>
        );
      case "arriving":
        return <StillArriving checking={checking} onCheck={() => void checkAgain()} />;
      case "notice":
        return notice ? <InlineAlert tone="info" message={notice} testID="import-notice" /> : null;
      case "invalid":
        return (
          <InlineAlert
            tone="info"
            message={invalidRowsLine(p.totals.errors)}
            testID="import-invalid"
          />
        );
      case "flaggedHead":
        return (
          <View style={styles.block} testID="import-flagged">
            <Text accessibilityRole="header" textStyle="heading.md">
              {IMPORT_ACCOUNTS.flaggedHeading}
            </Text>
            <Text textStyle="body.sm" color="secondary">
              {FLAGGED_HELP}
            </Text>
            {flagged.length > 1 ? (
              <TickBox
                label={IMPORT_ACCOUNTS.flaggedTickAll}
                checked={flaggedTicked === flagged.length}
                mixed={flaggedTicked > 0 && flaggedTicked < flagged.length}
                disabled={busy}
                testID="import-tick-flagged"
                onChange={() => toggle(flagged, flaggedTicked < flagged.length)}
              />
            ) : null}
          </View>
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
            hint={REVIEW.inTheImport(month, account, formatPounds(row.value))}
            checked={isRowSaved(row, choices)}
            disabled={busy}
            testID={`import-tick-${row.key}`}
            onChange={(checked) => toggle([row], checked)}
          />
        );
      }
      case "accountsHead":
        return (
          <View style={styles.block}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {IMPORT_ACCOUNTS.heading}
            </Text>
            <Text textStyle="body.sm" color="secondary" testID="import-accounts-help">
              {plan.accounts > 0 ? `${IMPORT_ACCOUNTS.willCreate(plan.accounts)} ` : ""}
              {IMPORT_ACCOUNTS.help}
            </Text>
          </View>
        );
      case "account": {
        const { ref } = item.entry.account;
        return (
          <ImportAccountRow
            entry={item.entry}
            existing={existingAccounts}
            map={map}
            onMatch={(id) => {
              setError(null);
              setNotice(null);
              setMap((m) => ({ ...m, [ref]: id }));
            }}
            choices={choices}
            onChoices={setChoices}
            open={open.has(ref)}
            onToggleOpen={() => setOpen((prev) => toggled(prev, ref))}
            disabled={busy}
          />
        );
      }
      case "month":
        return (
          <ImportMonthRow
            row={item.row}
            account={names.get(item.row.ref) ?? item.row.ref}
            saved={isRowSaved(item.row, choices)}
            onToggle={(checked) => toggle([item.row], checked)}
            disabled={busy}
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
        extraData={[choices, map, busy, plan]}
        keyExtractor={(item) =>
          item.kind === "flagged" || item.kind === "month"
            ? `${item.kind}:${item.row.key}`
            : item.kind === "account"
              ? `account:${item.entry.account.ref}`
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
        summary={loading ? REVIEW.updating : importPlanSentence(plan)}
        label={importSaveLabel(plan)}
        pendingLabel={REVIEW.saving}
        pending={committing}
        disabled={busy || !canSave || !isCurrent || isArriving}
        onCommit={() => void onCommit()}
        secondary={<DiscardImport disabled={committing || checking} onDiscard={discard} />}
      />
    </Screen>
  );
}

import {
  arrivedNotice,
  IMPORT_ACCOUNTS,
  joinedDescription,
  MATCHES,
  REVIEW_TABLE,
  reviewPlanSentence,
  reviewSaveLabel,
} from "@flump/copy/importReview";
import { INVOICE_STATUS_WARNING } from "@flump/copy/imports";
import {
  addsMortgage,
  balancesByAccount,
  choiceOf,
  daysLeft,
  deletedRecords,
  hasUnasked,
  isCurrent,
  isRowSaved,
  matchAccount,
  monthRange,
  netWorthShown,
  openReview,
  partlyReplaced,
  partsOf,
  propertyNameOf,
  previewAsk,
  reviewArrival,
  reviewCommit,
  reviewPlan,
  reviewSections,
  savesTaxRecords,
  shownReview,
  tickedBusinessDetails,
  tickedInvoiceStatus,
  tickState,
  toggleAll,
  toggleChange,
  toggleRows,
  typedName,
  usedBy,
  withMatchesAsked,
  withPreview,
  withTicks,
} from "@flump/finance-engine/imports";
import type {
  AccountRows,
  ChangeRow,
  CommitConfirmations,
  ExistingAccount,
  ImportBatch,
  ImportChoices,
  ImportMatch,
  ImportPreview,
  PreviewRow,
  ReviewGroup,
} from "@flump/finance-engine/imports";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Platform, View } from "react-native";
import type { HostInstance } from "react-native";
import { BusinessDetailsSheet } from "../../components/BusinessDetailsSheet/BusinessDetailsSheet";
import { Button } from "../../components/Button/Button";
import { ChangeGroupRow } from "../../components/ChangeGroupRow/ChangeGroupRow";
import { ChangeReviewRow } from "../../components/ChangeReviewRow/ChangeReviewRow";
import { CommitBar } from "../../components/CommitBar/CommitBar";
import { DeleteChangesSheet } from "../../components/DeleteChangesSheet/DeleteChangesSheet";
import { DiscardImport } from "../../components/DiscardImport/DiscardImport";
import { ImportAccountRow } from "../../components/ImportAccountRow/ImportAccountRow";
import { ImportMatchCard } from "../../components/ImportMatchCard/ImportMatchCard";
import { ImportMonthRow } from "../../components/ImportMonthRow/ImportMonthRow";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { InvoiceStatusSheet } from "../../components/InvoiceStatusSheet/InvoiceStatusSheet";
import { formatPounds } from "../../components/Money/Money";
import { NetWorthChange } from "../../components/NetWorthChange/NetWorthChange";
import { StillArriving } from "../../components/StillArriving/StillArriving";
import { Text } from "../../components/Text/Text";
import { TickBox } from "../../components/TickBox/TickBox";
import {
  CHANGES_COMMIT_ERROR,
  CHANGES_NEED_PLUS,
  CHANGES_PREVIEW_ERROR,
  CHANGES_STILL_ARRIVING,
  CHANGES_TITLE,
  changesDescription,
  changesExpiryLine,
  COMMIT_ERROR,
  COMMIT_MORTGAGE_CLOSED,
  expiryLine,
  FLAGGED_HELP,
  formatMonth,
  IMPORT_STILL_ARRIVING,
  invalidChangesLine,
  invalidRowsLine,
  kindLabel,
  PHONE,
  PREVIEW_ERROR,
  refusedCommitNotice,
  replaceLabel,
  REVIEW,
  reviewDescription,
} from "../../copy/imports";
import { isFeatureOn, useFeatures } from "../../data/features";
import {
  arrivalRefusal,
  isImportAreaClosed,
  isImportConflict,
  isPlanLimit,
} from "../../data/imports";
import type { ImportActions } from "../../data/imports";
import { isPlusRefusal } from "../../data/problems";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ImportReview.styles";
import {
  INITIAL_ITEMS,
  NothingToReview,
  ReviewHeading,
  ReviewInSetUpContext,
  ReviewScreen,
  toggled,
} from "./ReviewParts";

export interface OpenImportReviewProps {
  batch: ImportBatch;
  /** The dry run the review opens on. */
  initialPreview: ImportPreview;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  onSaved: () => void;
  onDiscarded?: () => void;
  now?: Date;
}

type Warning = keyof CommitConfirmations;

type Item =
  | {
      kind:
        | "intro"
        | "arriving"
        | "notice"
        | "invalid"
        | "netWorth"
        | "flaggedHead"
        | "accountsHead"
        | "everything";
    }
  | { kind: "matchHead"; title: string }
  | { kind: "match"; match: ImportMatch }
  | { kind: "flagged"; row: PreviewRow }
  | { kind: "account"; entry: AccountRows }
  | { kind: "month"; row: PreviewRow }
  | { kind: "section"; changeKind: string; rows: ReadonlyArray<ChangeRow>; tickAll: boolean }
  | { kind: "group"; group: ReviewGroup; open: boolean; held: boolean }
  | { kind: "change"; row: ChangeRow; nested: boolean };

const keyOf = (item: Item): string => {
  switch (item.kind) {
    case "matchHead":
      return `match-head:${item.title}`;
    case "match":
      return `match:${item.match.id}`;
    case "flagged":
    case "month":
      return `${item.kind}:${item.row.key}`;
    case "account":
      return `account:${item.entry.account.ref}`;
    case "section":
      return `section:${item.changeKind}`;
    case "group":
      return `group:${item.group.key}`;
    case "change":
      return `change:${item.row.ref}`;
    default:
      return item.kind;
  }
};

const STEP_SETTLE_MS = 500;

const WORDS = {
  accounts: {
    title: REVIEW.title,
    expiry: expiryLine,
    invalid: invalidRowsLine,
    arriving: IMPORT_STILL_ARRIVING,
    previewError: PREVIEW_ERROR,
    commitError: COMMIT_ERROR,
  },
  changes: {
    title: CHANGES_TITLE,
    expiry: changesExpiryLine,
    invalid: invalidChangesLine,
    arriving: CHANGES_STILL_ARRIVING,
    previewError: CHANGES_PREVIEW_ERROR,
    commitError: CHANGES_COMMIT_ERROR,
  },
};

const MATCH_AREAS = [
  { area: "accounts", title: MATCHES.accounts },
  { area: "budget", title: MATCHES.budget },
] as const;

/**
 * The review of an import that waits for the person, as web's `OpenImportReview`: set-up answers it
 * may repeat, then its accounts, balances and other records, saved together. Nothing is written
 * until they save. The long list is virtualised, with the save button held under it.
 */
export function OpenImportReview({
  batch,
  initialPreview,
  existingAccounts,
  actions,
  onSaved,
  onDiscarded,
  now,
}: OpenImportReviewProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const selfAssessmentAreaOn = isFeatureOn(useFeatures(), "selfAssessment");
  const setUp = useContext(ReviewInSetUpContext);
  const [review, setReview] = useState(() => openReview(initialPreview));
  const [isBack, setIsBack] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [warning, setWarning] = useState<Warning | null>(null);
  const [warningError, setWarningError] = useState<string | null>(null);
  // iOS drops a sheet presented while another is closing: the next warning waits for it.
  const [queued, setQueued] = useState<Warning | null>(null);
  const answered = useRef<string | null>(null);
  const movedAt = useRef(0);
  const headingRef = useRef<HostInstance>(null);
  const reviewRef = useRef(review);
  const actionsRef = useRef(actions);
  useEffect(() => {
    reviewRef.current = review;
    actionsRef.current = actions;
  }, [review, actions]);

  const { preview, map, picks, choices, changed } = review;
  const matches = useMemo(() => preview.matches ?? [], [preview]);
  const parts = partsOf(preview);
  const hasAccountsPart = parts.includes("accounts");
  const words = WORDS[hasAccountsPart ? "accounts" : "changes"];
  const { previewError } = words;
  const checkError = matches.length > 0 ? MATCHES.notChecked : previewError;
  const isMatching = matches.length > 0 && (isBack || hasUnasked(review));
  const netWorth = netWorthShown(review);
  const shown = useMemo(() => shownReview(review), [review]);
  const plan = useMemo(() => reviewPlan(shown, choices), [shown, choices]);
  const { changes, ticked } = shown;
  const { accounts, rows } = shown.preview;
  const deletes = useMemo(() => deletedRecords(review, shown), [review, shown]);
  const business = useMemo(() => tickedBusinessDetails(changes, ticked), [changes, ticked]);
  const invoices = useMemo(() => tickedInvoiceStatus(changes, ticked), [changes, ticked]);
  const warnings: Array<Warning> = [
    ...(business.length > 0 ? (["businessDetails"] as const) : []),
    ...(invoices.length > 0 ? (["invoiceStatus"] as const) : []),
    ...(deletes.length > 0 ? (["deletes"] as const) : []),
  ];
  const users = useMemo(() => usedBy(changes), [changes]);
  const sections = useMemo(() => reviewSections(changes), [changes]);
  const flagged = useMemo(() => rows.filter((r) => r.needsTick), [rows]);
  const isArriving = preview.stillArriving === true;
  const hasInvalid = preview.totals.errors > 0;

  const listRef = useRef<FlatList<Item>>(null);
  const toTop = useCallback(
    () => listRef.current?.scrollToOffset({ offset: 0, animated: false }),
    [],
  );
  const shownStep = useRef(isMatching);
  useEffect(() => {
    if (shownStep.current !== isMatching) {
      shownStep.current = isMatching;
      toTop();
      focusScreenReader(headingRef.current);
    }
  }, [isMatching, toTop]);
  const inSetUp = setUp !== null;
  useEffect(() => {
    if (inSetUp) {
      focusScreenReader(headingRef.current);
    }
  }, [inSetUp]);
  /** Says what arrived or changed, at the head of the list, and takes the page there. */
  const say = useCallback(
    (sentence: string) => {
      setNotice(sentence);
      toTop();
    },
    [toTop],
  );
  const clear = () => {
    setError(null);
    setWarningError(null);
    setNotice(null);
  };

  // Run the dry run again whenever the preview on screen was not worked out with these choices.
  useEffect(() => {
    if (isCurrent(reviewRef.current)) {
      setLoading(false);
      return;
    }
    const ask = previewAsk(reviewRef.current);
    const key = JSON.stringify([reviewRef.current.preview.version, ask]);
    if (key === answered.current) {
      setLoading(false);
      setHasFailed(true);
      setError(checkError);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    actionsRef.current
      .preview(ask, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) {
          return;
        }
        answered.current = key;
        setHasFailed(false);
        const before = reviewRef.current;
        const read = withPreview(before, next);
        setReview(read);
        if (next.version !== before.preview.version) {
          say(arrivedNotice(reviewArrival(before, next), false));
        } else if (!hasUnasked(before) && hasUnasked(read)) {
          say(MATCHES.askAgain);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHasFailed(true);
          setError(checkError);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [map, picks, preview, attempt, say, checkError]);

  const items = useMemo<Array<Item>>(() => {
    const list: Array<Item> = [{ kind: "intro" }];
    if (isArriving) {
      list.push({ kind: "arriving" });
    }
    if (notice) {
      list.push({ kind: "notice" });
    }
    if (isMatching) {
      if (netWorth) {
        list.push({ kind: "netWorth" });
      }
      for (const { area, title } of MATCH_AREAS) {
        const own = matches.filter((match) => match.area === area);
        if (own.length > 0) {
          list.push(
            { kind: "matchHead", title },
            ...own.map((match): Item => ({ kind: "match", match })),
          );
        }
      }
      return list;
    }
    if (hasInvalid && !notice) {
      list.push({ kind: "invalid" });
    }
    if (flagged.length > 0) {
      list.push({ kind: "flaggedHead" }, ...flagged.map((row): Item => ({ kind: "flagged", row })));
    }
    if (hasAccountsPart && (accounts.length > 0 || changes.length === 0)) {
      list.push({ kind: "accountsHead" });
    }
    for (const entry of balancesByAccount(accounts, rows)) {
      list.push({ kind: "account", entry });
      if (open.has(entry.account.ref)) {
        list.push(...entry.rows.map((row): Item => ({ kind: "month", row })));
      }
    }
    if (changes.length > 1) {
      list.push({ kind: "everything" });
    }
    for (const { kind, rows: own, groups, single } of sections) {
      list.push({
        kind: "section",
        changeKind: kind,
        rows: own,
        tickAll: sections.length > 1 && own.length > 1,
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
  }, [
    accounts,
    changed,
    changes,
    flagged,
    hasAccountsPart,
    hasInvalid,
    isArriving,
    isMatching,
    matches,
    netWorth,
    notice,
    open,
    rows,
    sections,
  ]);

  const readAgain = async (isRefused: boolean) => {
    const arrival = reviewArrival(review, await actions.preview(previewAsk(review)));
    setReview(arrival.review);
    return { ...arrival, words: arrivedNotice(arrival, isRefused) };
  };

  // While the app is still sending: read what is here now, keeping the person's choices.
  const checkAgain = async () => {
    setChecking(true);
    clear();
    try {
      say((await readAgain(false)).words);
    } catch {
      setError(previewError);
    } finally {
      setChecking(false);
    }
  };

  // Nothing was written. Check everything again and show what changed.
  const showWhatChanged = async (isConflict: boolean) => {
    try {
      const arrival = await readAgain(true);
      if (!isConflict || arrival.hasMore) {
        setIsBack(true);
        say(arrival.words);
        return;
      }
      const moved = arrival.review.changed.size;
      if (moved === 0 && arrival.unticked.length === 0) {
        setError(words.commitError);
        return;
      }
      say(
        refusedCommitNotice(
          moved,
          arrival.unticked.map((c) => c.kind),
        ),
      );
    } catch {
      setError(previewError);
    }
  };

  const commit = async (confirm: CommitConfirmations) => {
    setCommitting(true);
    clear();
    try {
      await actions.commit(reviewCommit(review, confirm), preview.version);
      setWarning(null);
      onSaved();
    } catch (error_) {
      const refusal = arrivalRefusal(error_);
      if (isImportConflict(error_) || refusal === "import_changed") {
        setWarning(null);
        await showWhatChanged(refusal === null);
        return;
      }
      // Unticking some is the way on, and the last warning may be about the deletes: say it on the page.
      if (isPlanLimit(error_) && invoices.length > 0) {
        setWarning(null);
        setError(INVOICE_STATUS_WARNING.limit);
        return;
      }
      if (isPlusRefusal(error_)) {
        setWarning(null);
        setError(CHANGES_NEED_PLUS);
        return;
      }
      const isMortgageClosed =
        isImportAreaClosed(error_) &&
        addsMortgage(
          accounts.filter((a) => !choices.leftAccounts.has(a.ref)),
          shown.map,
        );
      const message =
        refusal === "import_still_arriving"
          ? words.arriving
          : isMortgageClosed
            ? COMMIT_MORTGAGE_CLOSED
            : words.commitError;
      // The error shows in the warning that was confirmed last, which stays open.
      if (warnings.length > 0) {
        setWarningError(message);
      } else {
        setError(message);
      }
    } finally {
      setCommitting(false);
    }
  };

  /** Goes on past `confirmed`: to the next warning the ticked changes need, or to the save. */
  const goOn = (confirmed: Warning | null) => {
    const next = warnings[confirmed === null ? 0 : warnings.indexOf(confirmed) + 1];
    if (next === undefined) {
      void commit(Object.fromEntries(warnings.map((one) => [one, true])));
      return;
    }
    setWarningError(null);
    if (confirmed !== null && Platform.OS === "ios") {
      setWarning(null);
      setQueued(next);
    } else {
      setWarning(next);
    }
  };
  const warningProps = (one: Warning) => ({
    visible: warning === one,
    pending: committing,
    error: warningError,
    onConfirm: () => goOn(one),
    onCancel: () => setWarning(null),
    onDismiss: () => {
      if (queued !== null) {
        setQueued(null);
        setWarning(queued);
      }
    },
  });

  const goTo = (next: "matches" | "review") => {
    clear();
    movedAt.current = Date.now();
    setIsBack(next === "matches");
    if (next === "review") {
      setReview(withMatchesAsked);
    }
  };
  const tryAgain = () => {
    clear();
    answered.current = null;
    setAttempt((n) => n + 1);
  };
  const partly = partlyReplaced(review, shown).map((match) => match.name);
  const discard = async () => {
    await actions.discard();
    onDiscarded?.();
  };

  const title = isMatching ? MATCHES.title : (setUp?.title ?? words.title);
  if (preview.accounts.length === 0 && (preview.changes ?? []).length === 0 && !isArriving) {
    return (
      <NothingToReview title={title} batch={batch} headingRef={headingRef} onDiscard={discard} />
    );
  }

  const isWorking = committing || checking;
  const busy = isWorking || loading;
  const isReady = !busy && isCurrent(review);
  const canTryAgain = hasFailed && !isCurrent(review) && !busy;
  const save = () => {
    if (Date.now() - movedAt.current > STEP_SETTLE_MS) {
      goOn(null);
    }
  };
  const summary = loading ? REVIEW.updating : reviewPlanSentence(plan);
  const description = isMatching
    ? MATCHES.lead
    : parts.length > 1
      ? joinedDescription({
          accounts: accounts.length,
          balances: rows.length,
          changes: changes.length,
        })
      : hasAccountsPart
        ? reviewDescription(rows.length, accounts.length, monthRange(rows))
        : changesDescription(changes.length, [...new Set(changes.map((c) => c.kind))]);

  const names = new Map(
    accounts.map((a) => [a.ref, (shown.map[a.ref] ? "" : typedName(choices, a.ref)) || a.name]),
  );
  const flaggedTicked = flagged.filter((r) => isRowSaved(r, choices)).length;
  const setChoices = (next: ImportChoices) => setReview((prev) => ({ ...prev, choices: next }));
  const toggleBalances = (own: ReadonlyArray<PreviewRow>, checked: boolean) =>
    setChoices(
      toggleRows(
        rows,
        choices,
        own.map((r) => r.key),
        checked,
      ),
    );
  const toggleChanges = (own: ReadonlyArray<ChangeRow>, checked: boolean) =>
    setReview((prev) => withTicks(prev, (all, before) => toggleAll(all, before, own, checked)));

  /** One tick for several rows; nothing when it could tick none of them. */
  const tickAll = (label: string, spoken: string, own: ReadonlyArray<ChangeRow>, id: string) => {
    const state = tickState(own, ticked);
    return state === "nothing" ? null : (
      <TickBox
        label={label}
        accessibilityLabel={spoken}
        checked={state === "all"}
        mixed={state === "some"}
        disabled={busy}
        onChange={() => toggleChanges(own, state !== "all")}
        testID={id}
      />
    );
  };

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case "intro":
        return (
          <View style={styles.block}>
            <ReviewHeading title={title} batch={batch} headingRef={headingRef} />
            {setUp && !isMatching ? <Text color="secondary">{setUp.description}</Text> : null}
            <Text color="secondary" testID="import-description">
              {description}
            </Text>
            {isMatching ? null : (
              <Text color="secondary" testID="import-expiry">
                {words.expiry(daysLeft(preview.expiresAt, now))}
              </Text>
            )}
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
            message={words.invalid(preview.totals.errors)}
            testID="import-invalid"
          />
        );
      case "netWorth":
        return netWorth ? (
          <NetWorthChange {...netWorth} updating={loading} testID="import-net-worth" />
        ) : null;
      case "matchHead":
        return (
          <Text accessibilityRole="header" textStyle="heading.md">
            {item.title}
          </Text>
        );
      case "match": {
        const { match } = item;
        return (
          <ImportMatchCard
            match={match}
            choice={choiceOf(match, picks)}
            disabled={isWorking}
            onPick={(choice) => {
              clear();
              setReview((prev) => ({ ...prev, picks: { ...prev.picks, [match.id]: choice } }));
            }}
          />
        );
      }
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
                onChange={() => toggleBalances(flagged, flaggedTicked < flagged.length)}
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
            onChange={(checked) => toggleBalances([row], checked)}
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
              {plan.balances.accounts > 0
                ? `${IMPORT_ACCOUNTS.willCreate(plan.balances.accounts)} `
                : ""}
              {IMPORT_ACCOUNTS.help}
            </Text>
          </View>
        );
      case "account": {
        const { ref } = item.entry.account;
        return (
          <ImportAccountRow
            entry={item.entry}
            propertyName={propertyNameOf(item.entry.account, accounts, {
              map: shown.map,
              choices,
              existing: existingAccounts,
            })}
            existing={existingAccounts}
            map={shown.map}
            onMatch={(id) => {
              clear();
              setReview((prev) => matchAccount(prev, ref, id));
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
            onToggle={(checked) => toggleBalances([item.row], checked)}
            disabled={busy}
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
            onToggleAll={(checked) => toggleChanges(group.rows, checked)}
            open={item.open}
            onToggleOpen={item.held ? undefined : () => setOpen((prev) => toggled(prev, group.key))}
            disabled={busy}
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
            disabled={busy}
            onToggle={(ref, checked) =>
              setReview((prev) =>
                withTicks(prev, (all, before) => toggleChange(all, before, ref, checked)),
              )
            }
          />
        );
    }
  };

  const discardButton = <DiscardImport disabled={isWorking} onDiscard={discard} />;
  return (
    <ReviewScreen scroll={false} testID="import-review">
      <FlatList
        ref={listRef}
        style={styles.list}
        contentContainerStyle={styles.content}
        data={items}
        extraData={[review, busy, plan]}
        keyExtractor={keyOf}
        renderItem={renderItem}
        // The head of the review and its first rows fill a tall phone; the rest is drawn as it scrolls in.
        initialNumToRender={INITIAL_ITEMS}
        keyboardShouldPersistTaps="handled"
        testID="import-list"
      />
      {error ? <InlineAlert message={error} testID="import-error" /> : null}
      {partly.length > 0 && !isMatching ? (
        <InlineAlert tone="info" message={MATCHES.partly(partly)} testID="import-partly" />
      ) : null}
      {isMatching ? (
        <CommitBar
          key="matches"
          summary={loading ? REVIEW.updating : MATCHES.nextLine(plan)}
          label={canTryAgain ? MATCHES.tryAgain : MATCHES.next}
          pendingLabel={MATCHES.next}
          disabled={!isReady && !canTryAgain}
          onCommit={canTryAgain ? tryAgain : () => goTo("review")}
          secondary={discardButton}
        />
      ) : (
        <CommitBar
          key="review"
          summary={summary}
          label={canTryAgain ? MATCHES.tryAgain : reviewSaveLabel(plan)}
          pendingLabel={REVIEW.saving}
          pending={committing && warning === null}
          disabled={!canTryAgain && (!isReady || plan.writes === 0 || isArriving)}
          onCommit={canTryAgain ? tryAgain : save}
          secondary={
            matches.length > 0 ? (
              <>
                <Button
                  label={MATCHES.back}
                  variant="outline"
                  disabled={isWorking}
                  testID="import-back-step"
                  onPress={() => goTo("matches")}
                />
                {discardButton}
              </>
            ) : (
              discardButton
            )
          }
        />
      )}
      <BusinessDetailsSheet changes={business} {...warningProps("businessDetails")} />
      <InvoiceStatusSheet
        changes={invoices}
        selfAssessmentAreaOn={selfAssessmentAreaOn}
        taxRecordsToo={savesTaxRecords(changes, ticked)}
        {...warningProps("invoiceStatus")}
      />
      <DeleteChangesSheet deletes={deletes} {...warningProps("deletes")} />
    </ReviewScreen>
  );
}

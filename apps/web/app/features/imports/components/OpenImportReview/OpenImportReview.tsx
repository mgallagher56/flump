import {
  arrivedNotice,
  joinedDescription,
  MATCHES,
  NOTHING_TO_REVIEW,
  reviewPlanSentence,
  reviewSaveLabel,
} from "@flump/copy/importReview";
import { INVOICE_STATUS_WARNING } from "@flump/copy/imports";
import {
  addsMortgage,
  daysLeft,
  deletedRecords,
  hasUnasked,
  isCurrent,
  matchAccount,
  monthRange,
  netWorthShown,
  openReview,
  partlyReplaced,
  partsOf,
  previewAsk,
  reviewArrival,
  reviewCommit,
  reviewPlan,
  savesTaxRecords,
  shownReview,
  tickedBusinessDetails,
  tickedInvoiceStatus,
  toggleAll,
  toggleChange,
  withMatchesAsked,
  withPreview,
  withTicks,
} from "@flump/finance-engine/imports";
import type {
  CommitConfirmations,
  ExistingAccount,
  ImportBatch,
  ImportChoices,
  ImportPreview,
} from "@flump/finance-engine/imports";
import { Button, EmptyState, InlineAlert, PageBody, PageHeader } from "@repo/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { useAlertInView } from "~/hooks/useAlertInView";
import { BackendError, isAreaClosed } from "~/services/backend-error";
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
  IMPORT_STILL_ARRIVING,
  invalidChangesLine,
  invalidRowsLine,
  PREVIEW_ERROR,
  refusedCommitNotice,
  reviewDescription,
} from "../../importCopy";
import { arrivalRefusal } from "../../useImportActions";
import type { ImportActions } from "../../useImportActions";
import { AccountsReviewTable } from "../AccountsReviewTable/AccountsReviewTable";
import { BusinessDetailsDialog } from "../BusinessDetailsDialog/BusinessDetailsDialog";
import { ChangeReviewTable } from "../ChangeReviewTable/ChangeReviewTable";
import { DeleteChangesDialog } from "../DeleteChangesDialog/DeleteChangesDialog";
import { DiscardImport } from "../DiscardImport/DiscardImport";
import { FlaggedBalances } from "../FlaggedBalances/FlaggedBalances";
import { ImportStatusBadge } from "../ImportStatusBadge/ImportStatusBadge";
import { InvoiceStatusDialog } from "../InvoiceStatusDialog/InvoiceStatusDialog";
import { MatchReview } from "../MatchReview/MatchReview";
import { ReviewSaveArea } from "../ReviewSaveArea/ReviewSaveArea";
import { StillArriving } from "../StillArriving/StillArriving";
import { statusLine, stepButtons } from "./OpenImportReview.styles";

export interface OpenImportReviewProps {
  batch: ImportBatch;
  /** The dry run the review opens on. */
  initialPreview: ImportPreview;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  onSaved: (batch: ImportBatch) => void;
  onDiscarded: (batch: ImportBatch) => void;
  now?: Date;
  heading?: { title: string; description: string };
}

const UPDATING = "Updating changes…";

const isPlanLimit = (error: unknown) =>
  error instanceof BackendError && error.code === "plan_limit_reached";

const needsPlus = (error: unknown) =>
  isPlanLimit(error) || (error instanceof BackendError && error.code === "plus_required");

const isImportConflict = (error: unknown) =>
  error instanceof BackendError && error.status === 409 && error.code === "import_conflict";

const STEP_SETTLE_MS = 500;

const commitButton = () => document.getElementById("import-commit");

type Warning = keyof CommitConfirmations;

const WORDS = {
  accounts: {
    title: "Review import",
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

/**
 * The review of an import that waits for the person: set-up answers it may repeat, then its
 * accounts, balances and other records, saved together. Nothing is written until they save.
 */
export const OpenImportReview: FC<OpenImportReviewProps> = ({
  batch,
  initialPreview,
  existingAccounts,
  actions,
  onSaved,
  onDiscarded,
  now,
  heading,
}) => {
  const [review, setReview] = useState(() => openReview(initialPreview));
  const [isBack, setIsBack] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [warning, setWarning] = useState<Warning | null>(null);
  const [warningError, setWarningError] = useState<string | null>(null);
  const answered = useRef<string | null>(null);
  const movedAt = useRef(0);
  const hasRetried = useRef(false);
  const reviewRef = useRef(review);
  const actionsRef = useRef(actions);
  useEffect(() => {
    reviewRef.current = review;
    actionsRef.current = actions;
  }, [review, actions]);

  const { preview, picks, choices, changed } = review;
  const matches = preview.matches ?? [];
  const parts = partsOf(preview);
  const hasAccountsPart = parts.includes("accounts");
  const words = WORDS[hasAccountsPart ? "accounts" : "changes"];
  const { previewError } = words;
  const checkError = matches.length > 0 ? MATCHES.notChecked : previewError;
  const isMatching = matches.length > 0 && (isBack || hasUnasked(review));
  const shown = useMemo(() => shownReview(review), [review]);
  const plan = useMemo(() => reviewPlan(shown, choices), [shown, choices]);
  const { changes, ticked } = shown;
  const deletes = useMemo(() => deletedRecords(review, shown), [review, shown]);
  const business = useMemo(() => tickedBusinessDetails(changes, ticked), [changes, ticked]);
  const invoices = useMemo(() => tickedInvoiceStatus(changes, ticked), [changes, ticked]);
  const warnings: Array<Warning> = [
    ...(business.length > 0 ? (["businessDetails"] as const) : []),
    ...(invoices.length > 0 ? (["invoiceStatus"] as const) : []),
    ...(deletes.length > 0 ? (["deletes"] as const) : []),
  ];

  const { alertProps: noticeProps, show: showNotice } = useAlertInView("import-notice");
  const say = useCallback(
    (sentence: string) => {
      setNotice(sentence);
      showNotice();
    },
    [showNotice],
  );
  const clear = () => {
    setError(null);
    setWarningError(null);
    setNotice(null);
  };

  const { map } = review;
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

  const readAgain = async (isRefused: boolean) => {
    const arrival = reviewArrival(review, await actions.preview(previewAsk(review)));
    setReview(arrival.review);
    return { ...arrival, words: arrivedNotice(arrival, isRefused) };
  };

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
      onSaved(await actions.commit(reviewCommit(review, confirm), preview.version));
    } catch (error_) {
      const refusal = arrivalRefusal(error_);
      if (isImportConflict(error_) || refusal === "import_changed") {
        setWarning(null);
        await showWhatChanged(refusal === null);
        return;
      }
      if (isPlanLimit(error_) && invoices.length > 0) {
        setWarning(null);
        setError(INVOICE_STATUS_WARNING.limit);
        return;
      }
      if (needsPlus(error_)) {
        setWarning(null);
        setError(CHANGES_NEED_PLUS);
        return;
      }
      const isMortgageClosed =
        isAreaClosed(error_) &&
        addsMortgage(
          shown.preview.accounts.filter((a) => !choices.leftAccounts.has(a.ref)),
          shown.map,
        );
      const message =
        refusal === "import_still_arriving"
          ? words.arriving
          : isMortgageClosed
            ? COMMIT_MORTGAGE_CLOSED
            : words.commitError;
      if (warnings.length > 0) {
        setWarningError(message);
      } else {
        setError(message);
      }
    } finally {
      setCommitting(false);
    }
  };

  const goOn = async (confirmed: Warning | null) => {
    const next = warnings[confirmed === null ? 0 : warnings.indexOf(confirmed) + 1];
    if (next !== undefined) {
      setWarningError(null);
      setWarning(next);
      return;
    }
    await commit(Object.fromEntries(warnings.map((one) => [one, true])));
  };
  const warningProps = (one: Warning) => ({
    error: warningError,
    onConfirm: () => goOn(one),
    onOpenChange: (open: boolean) => setWarning(open ? one : null),
    open: warning === one,
    pending: committing,
    returnFocusTo: commitButton,
  });

  const goTo = (next: "matches" | "review") => {
    clear();
    movedAt.current = Date.now();
    setIsBack(next === "matches");
    if (next === "review") {
      setReview(withMatchesAsked);
    }
  };
  const shownStep = useRef(isMatching);
  useEffect(() => {
    if (shownStep.current !== isMatching) {
      shownStep.current = isMatching;
      if (document.getElementById("import-notice")) {
        return;
      }
      const heading = document.getElementById("import-review")?.querySelector("h1");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus();
      }
    }
  }, [isMatching]);
  const tryAgain = () => {
    clear();
    hasRetried.current = true;
    answered.current = null;
    setAttempt((n) => n + 1);
  };
  const partly = partlyReplaced(review, shown).map((match) => match.name);

  const isArriving = preview.stillArriving === true;
  const isBusy = committing || checking;
  const hasRows = preview.accounts.length > 0 || (preview.changes ?? []).length > 0 || isArriving;
  const isReady = !loading && !isBusy && isCurrent(review);
  const canTryAgain = hasFailed && !isCurrent(review) && !isBusy;
  useEffect(() => {
    if (isReady && hasRetried.current) {
      hasRetried.current = false;
      document.getElementById(isMatching ? "import-next-step" : "import-commit")?.focus();
    }
  }, [isReady, isMatching]);
  const retry = (
    <Button data-testid="import-try-again" id="import-try-again" onClick={tryAgain} type="button">
      {MATCHES.tryAgain}
    </Button>
  );
  const changeCount = (preview.changes ?? []).length;
  const description = isMatching
    ? MATCHES.lead
    : parts.length > 1
      ? joinedDescription({
          accounts: shown.preview.accounts.length,
          balances: shown.preview.rows.length,
          changes: changes.length,
        })
      : hasAccountsPart
        ? reviewDescription(preview.rows.length, preview.accounts.length, monthRange(preview.rows))
        : changesDescription(changeCount, [...new Set(changes.map((c) => c.kind))]);
  const discard = (
    <DiscardImport disabled={isBusy} onDiscard={actions.discard} onDiscarded={onDiscarded} />
  );
  const header = (
    <>
      {heading ? null : <BackLink to="/app/imports">Back to imports</BackLink>}
      <PageHeader
        actions={hasRows ? discard : null}
        badge={heading ? null : <ImportStatusBadge batch={batch} />}
        description={isMatching ? description : (heading?.description ?? description)}
        title={isMatching ? MATCHES.title : (heading?.title ?? words.title)}
      />
    </>
  );

  if (!hasRows) {
    return (
      <PageBody data-testid="import-review" id="import-review">
        {header}
        <EmptyState
          action={discard}
          description={NOTHING_TO_REVIEW.body}
          id="import-empty"
          title={NOTHING_TO_REVIEW.title}
        />
      </PageBody>
    );
  }

  const alerts = (
    <>
      {isArriving ? <StillArriving checking={checking} onCheck={() => void checkAgain()} /> : null}
      {notice && !error ? (
        <div {...noticeProps}>
          <InlineAlert tone="info">{notice}</InlineAlert>
        </div>
      ) : null}
    </>
  );
  const summary = loading ? UPDATING : reviewPlanSentence(plan);

  if (isMatching) {
    return (
      <PageBody data-testid="import-review" id="import-review" key="matches">
        {header}
        {alerts}
        <ReviewSaveArea
          action={
            <div className={stepButtons()}>
              {canTryAgain ? retry : null}
              <Button
                data-testid="import-next-step"
                disabled={!isReady}
                id="import-next-step"
                onClick={() => goTo("review")}
                type="button"
              >
                {MATCHES.next}
              </Button>
            </div>
          }
          error={error}
          summary={loading ? UPDATING : MATCHES.nextLine(plan)}
        >
          <MatchReview
            disabled={isBusy}
            loading={loading}
            matches={matches}
            netWorth={netWorthShown(review) ?? null}
            onPick={(id, choice) => {
              clear();
              setReview((prev) => ({ ...prev, picks: { ...prev.picks, [id]: choice } }));
            }}
            picks={picks}
          />
        </ReviewSaveArea>
      </PageBody>
    );
  }

  const setChoices = (next: ImportChoices) => setReview((prev) => ({ ...prev, choices: next }));
  return (
    <PageBody data-testid="import-review" id="import-review" key="review">
      {header}
      <p className={statusLine()} data-testid="import-status" id="import-status">
        {summary} {words.expiry(daysLeft(preview.expiresAt, now))}
      </p>
      {alerts}
      {preview.totals.errors > 0 && !notice && !error ? (
        <InlineAlert tone="info">{words.invalid(preview.totals.errors)}</InlineAlert>
      ) : null}
      {partly.length > 0 ? (
        <div data-testid="import-partly" id="import-partly">
          <InlineAlert tone="info">{MATCHES.partly(partly)}</InlineAlert>
        </div>
      ) : null}

      <ReviewSaveArea
        action={
          <div className={stepButtons()}>
            {matches.length > 0 ? (
              <Button
                data-testid="import-back-step"
                disabled={isBusy}
                id="import-back-step"
                onClick={() => goTo("matches")}
                type="button"
                variant="outline"
              >
                {MATCHES.back}
              </Button>
            ) : null}
            {canTryAgain ? retry : null}
            <Button
              data-testid="import-commit"
              disabled={!isReady || plan.writes === 0 || isArriving}
              id="import-commit"
              onClick={() => {
                if (Date.now() - movedAt.current > STEP_SETTLE_MS) {
                  void goOn(null);
                }
              }}
              type="button"
            >
              {committing && warning === null ? "Saving…" : reviewSaveLabel(plan)}
            </Button>
          </div>
        }
        error={error}
        summary={summary}
      >
        {hasAccountsPart && (shown.preview.accounts.length > 0 || changeCount === 0) ? (
          <>
            <FlaggedBalances
              accounts={shown.preview.accounts}
              choices={choices}
              disabled={isBusy || loading}
              onChoices={setChoices}
              rows={shown.preview.rows}
            />
            <AccountsReviewTable
              choices={choices}
              disabled={isBusy || loading}
              existing={existingAccounts}
              isMatchDisabled={isBusy}
              map={shown.map}
              onChoices={setChoices}
              onMatch={(ref, id) => {
                clear();
                setReview((prev) => matchAccount(prev, ref, id));
              }}
              preview={shown.preview}
            />
          </>
        ) : null}
        {changes.length > 0 || !hasAccountsPart ? (
          <ChangeReviewTable
            changed={changed}
            changes={changes}
            disabled={isBusy || loading}
            onToggle={(ref, checked) =>
              setReview((prev) =>
                withTicks(prev, (rows, now_) => toggleChange(rows, now_, ref, checked)),
              )
            }
            onToggleAll={(rows, checked) =>
              setReview((prev) =>
                withTicks(prev, (all, now_) => toggleAll(all, now_, rows, checked)),
              )
            }
            ticked={ticked}
          />
        ) : null}
      </ReviewSaveArea>

      <BusinessDetailsDialog changes={business} {...warningProps("businessDetails")} />
      <InvoiceStatusDialog
        changes={invoices}
        taxRecordsToo={savesTaxRecords(changes, ticked)}
        {...warningProps("invoiceStatus")}
      />
      <DeleteChangesDialog deletes={deletes} {...warningProps("deletes")} />
    </PageBody>
  );
};

import {
  canUndoChanges,
  changedSince,
  changePlan,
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
} from "@flump/finance-engine/imports";
import type { ImportBatch, ImportPreview } from "@flump/finance-engine/imports";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  PageBody,
  PageHeader,
  StatusBadge,
} from "@repo/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { BackendError } from "~/services/backend-error";
import {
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
  refusedCommitNotice,
  STATUS_LABEL,
  STATUS_TONE,
  UNDO_EXPIRED_LINE,
  undoUntilLine,
} from "../../importCopy";
import { arrivalRefusal } from "../../useImportActions";
import type { CommitConfirmations, ImportActions } from "../../useImportActions";
import { BusinessDetailsDialog } from "../BusinessDetailsDialog/BusinessDetailsDialog";
import { ChangeReviewTable } from "../ChangeReviewTable/ChangeReviewTable";
import { DeleteChangesDialog } from "../DeleteChangesDialog/DeleteChangesDialog";
import { ReviewSaveArea } from "../ReviewSaveArea/ReviewSaveArea";
import { actionsRow, statusLine } from "./ChangeSetReview.styles";

export interface ChangeSetReviewProps {
  batch: ImportBatch;
  /** The dry run of the staged changes; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  actions: ImportActions;
  now?: Date;
}

/** The way back to the list, above the heading in every state (one pattern for every sub-page). */
const BACK_LINK = <BackLink to="/app/imports">Back to imports</BackLink>;

const isImportConflict = (error: unknown) =>
  error instanceof BackendError && error.status === 409 && error.code === "import_conflict";

/**
 * The save button, where focus returns when a warning closes. The delete warning can open from
 * the business details warning, which is gone by the time the delete warning closes, so its own
 * opener cannot take focus back (WCAG 2.4.3).
 */
const commitButton = () => document.getElementById("import-commit");

/**
 * The review, commit and undo flow for a change set (adds, edits and deletes prepared by an AI
 * connection). Nothing is written until the user confirms. A ticked change to the business
 * details goes through the business details warning first, whose confirm alone sends
 * `confirmBusinessDetails`; any ticked delete then goes through the delete warning, whose confirm
 * alone sends `confirmDeletes`. A commit refused because a record changed writes nothing: the
 * page checks the changes again and marks the ones that changed.
 */
export const ChangeSetReview: FC<ChangeSetReviewProps> = ({
  batch: loadedBatch,
  initialPreview,
  actions,
  now,
}) => {
  const [batch, setBatch] = useState<ImportBatch>(loadedBatch);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [ticked, setTicked] = useState<Set<string>>(() =>
    initialChangeSelection(initialPreview?.changes ?? []),
  );
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  // Counts every refused commit, so a second conflict with the same text still moves focus.
  const [noticeKey, setNoticeKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [businessOpen, setBusinessOpen] = useState(false);
  const [businessError, setBusinessError] = useState<string | null>(null);
  // The business details warning was confirmed on the way to the delete warning.
  const [businessConfirmed, setBusinessConfirmed] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const movedByAction = useRef(false);

  // A reload of the route's data (after commit or undo) replaces the batch shown.
  const [loaded, setLoaded] = useState(loadedBatch);
  if (loaded !== loadedBatch) {
    setLoaded(loadedBatch);
    setBatch(loadedBatch);
  }

  // After commit or undo the triggering button is gone: move focus to the outcome line.
  useEffect(() => {
    if (movedByAction.current && (batch.status === "committed" || batch.status === "reverted")) {
      movedByAction.current = false;
      resultRef.current?.focus();
    }
  }, [batch.status]);

  // After a refused commit, take focus to the notice that says what changed.
  useEffect(() => {
    if (noticeKey > 0) {
      noticeRef.current?.focus();
    }
  }, [noticeKey]);

  const changes = useMemo(() => preview?.changes ?? [], [preview]);
  const plan = useMemo(() => changePlan(changes, ticked), [changes, ticked]);
  const deletes = useMemo(() => tickedDeletes(changes, ticked), [changes, ticked]);
  const business = useMemo(() => tickedBusinessDetails(changes, ticked), [changes, ticked]);

  const commit = async (confirm: CommitConfirmations) => {
    setCommitting(true);
    setError(null);
    setDeleteError(null);
    setBusinessError(null);
    setNotice(null);
    try {
      const done = await actions.commitChanges(
        tickedRefs(changes, ticked),
        confirm,
        preview?.version,
      );
      movedByAction.current = true;
      setDeleteOpen(false);
      setBusinessOpen(false);
      setBatch(done);
    } catch (error_) {
      const refusal = arrivalRefusal(error_);
      if (!isImportConflict(error_) && refusal !== "import_changed") {
        const message =
          refusal === "import_still_arriving" ? CHANGES_STILL_ARRIVING : CHANGES_COMMIT_ERROR;
        // The error shows in the warning the user confirmed, which stays open.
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
  const onBusinessConfirm = async () => {
    if (deletes.length > 0) {
      setBusinessOpen(false);
      setBusinessConfirmed(true);
      openDeleteWarning();
      return;
    }
    await commit({ businessDetails: true });
  };

  const onUndo = async () => {
    setUndoing(true);
    setUndoError(null);
    try {
      const done = await actions.revert();
      movedByAction.current = true;
      setUndoOpen(false);
      setBatch(done);
    } catch {
      setUndoError(CHANGES_REVERT_ERROR);
    } finally {
      setUndoing(false);
    }
  };

  const badge = (
    <StatusBadge variant={STATUS_TONE[batch.status]}>{STATUS_LABEL[batch.status]}</StatusBadge>
  );

  if (batch.status === "expired" || (batch.status === "staged" && !preview)) {
    return (
      <PageBody data-testid="import-review" id="import-review">
        {BACK_LINK}
        <PageHeader badge={badge} title={CHANGES_TITLE} />
        <EmptyState
          description={CHANGES_EXPIRED_BODY}
          id="import-expired"
          title={CHANGES_EXPIRED_TITLE}
        />
      </PageBody>
    );
  }

  if (batch.status === "committed" || batch.status === "reverted") {
    const reverted = batch.status === "reverted";
    const counts = batch.counts.changes;
    const saved = counts?.saved ?? 0;
    const skipped = counts?.skipped ?? 0;
    const deadline = undoDeadline(batch.committedAt);
    const canUndo = !reverted && canUndoChanges(batch.committedAt, now);
    return (
      <PageBody data-testid="import-review" id="import-review">
        {BACK_LINK}
        <PageHeader badge={badge} title={reverted ? CHANGES_UNDONE_TITLE : CHANGES_SAVED_TITLE} />
        {reverted && batch.revertedAt ? (
          <p className={statusLine()}>Undone on {formatDate(batch.revertedAt)}.</p>
        ) : batch.committedAt ? (
          <p className={statusLine()}>Saved on {formatDate(batch.committedAt)}.</p>
        ) : null}
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree. */}
        <p className={statusLine()} id="import-result" ref={resultRef} role="status" tabIndex={-1}>
          {reverted && batch.revert
            ? changesUndoneSentence(batch.revert)
            : changesSavedSentence(saved, skipped)}
        </p>
        {reverted ? null : canUndo && deadline !== null ? (
          <>
            <p className={statusLine()}>{undoUntilLine(formatDate(deadline.toISOString()))}</p>
            <div className={actionsRow()}>
              <Button
                data-testid="import-undo"
                id="import-undo"
                onClick={() => setUndoOpen(true)}
                type="button"
                variant="secondary"
              >
                {CHANGES_UNDO_LABEL}
              </Button>
            </div>
          </>
        ) : (
          <p className={statusLine()}>{UNDO_EXPIRED_LINE}</p>
        )}
        <ConfirmDialog
          scope="bulk"
          tone="danger"
          cancelLabel="Cancel"
          confirmLabel={CHANGES_UNDO_LABEL}
          description={CHANGES_UNDO_CONFIRM}
          error={undoError}
          id="import-undo-dialog"
          onConfirm={onUndo}
          onOpenChange={setUndoOpen}
          open={undoOpen}
          pending={undoing}
          pendingLabel="Undoing…"
          title={CHANGES_UNDO_TITLE}
        />
      </PageBody>
    );
  }

  // Staged, with a preview.
  const p = preview;
  const writes = plan.add + plan.edit + plan.delete;
  const kinds = [...new Set(changes.map((c) => c.kind))];
  return (
    <PageBody data-testid="import-review" id="import-review">
      {BACK_LINK}
      <PageHeader
        badge={badge}
        description={changesDescription(changes.length, kinds)}
        title={CHANGES_TITLE}
      />
      <p className={statusLine()} data-testid="import-status" id="import-status">
        {changePlanSentence(plan)} {changesExpiryLine(daysLeft(p.expiresAt, now))}
      </p>

      {error ? null : notice ? (
        <div data-testid="change-conflict" id="change-conflict" ref={noticeRef} tabIndex={-1}>
          <InlineAlert tone="info">{notice}</InlineAlert>
        </div>
      ) : p.totals.errors > 0 ? (
        <InlineAlert tone="info">{invalidChangesLine(p.totals.errors)}</InlineAlert>
      ) : null}

      <ReviewSaveArea
        action={
          <Button
            data-testid="import-commit"
            id="import-commit"
            disabled={committing || writes === 0}
            onClick={onSave}
            type="button"
          >
            {committing && !deleteOpen && !businessOpen ? "Saving…" : changesCommitLabel(writes)}
          </Button>
        }
        summary={changePlanSentence(plan)}
      >
        <ChangeReviewTable
          changed={changed}
          changes={changes}
          disabled={committing}
          onToggle={(ref, checked) =>
            setTicked((prev) => toggleChange(changes, prev, ref, checked))
          }
          ticked={ticked}
        />

        {error ? (
          <InlineAlert data-testid="import-error" id="import-error" tone="danger">
            {error}
          </InlineAlert>
        ) : null}
      </ReviewSaveArea>

      <BusinessDetailsDialog
        changes={business}
        error={businessError}
        onConfirm={onBusinessConfirm}
        onOpenChange={setBusinessOpen}
        open={businessOpen}
        pending={committing}
        returnFocusTo={commitButton}
      />

      <DeleteChangesDialog
        deletes={deletes}
        error={deleteError}
        onConfirm={() => commit({ deletes: true, businessDetails: businessConfirmed })}
        onOpenChange={setDeleteOpen}
        open={deleteOpen}
        pending={committing}
        returnFocusTo={commitButton}
      />
    </PageBody>
  );
};

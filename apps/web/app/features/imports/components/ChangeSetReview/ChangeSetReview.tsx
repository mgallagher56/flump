import { ARRIVED, changePlanSentence, NOTHING_TO_REVIEW } from "@flump/copy/importReview";
import {
  changedSince,
  changesAfterArrival,
  changePlan,
  daysLeft,
  initialChangeSelection,
  keepReadyTicks,
  tickedBusinessDetails,
  tickedDeletes,
  tickedRefs,
  toggleAll,
  toggleChange,
  untickedForRequired,
} from "@flump/finance-engine/imports";
import type { ImportBatch, ImportPreview } from "@flump/finance-engine/imports";
import { Button, EmptyState, InlineAlert, PageBody, PageHeader } from "@repo/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { useAlertInView } from "~/hooks/useAlertInView";
import { BackendError } from "~/services/backend-error";
import {
  CHANGES_ARRIVED,
  CHANGES_COMMIT_ERROR,
  CHANGES_STILL_ARRIVING,
  DRAFTS_UNTICKED,
  CHANGES_PREVIEW_ERROR,
  CHANGES_TITLE,
  changesCommitLabel,
  changesDescription,
  changesExpiryLine,
  invalidChangesLine,
  refusedCommitNotice,
} from "../../importCopy";
import { arrivalRefusal } from "../../useImportActions";
import type { CommitConfirmations, ImportActions } from "../../useImportActions";
import { BusinessDetailsDialog } from "../BusinessDetailsDialog/BusinessDetailsDialog";
import { ChangeReviewTable } from "../ChangeReviewTable/ChangeReviewTable";
import { ClosedImport } from "../ClosedImport/ClosedImport";
import { DeleteChangesDialog } from "../DeleteChangesDialog/DeleteChangesDialog";
import { DiscardImport } from "../DiscardImport/DiscardImport";
import { ImportStatusBadge } from "../ImportStatusBadge/ImportStatusBadge";
import { ReviewSaveArea } from "../ReviewSaveArea/ReviewSaveArea";
import { SavedImport } from "../SavedImport/SavedImport";
import { StillArriving } from "../StillArriving/StillArriving";
import { statusLine } from "./ChangeSetReview.styles";

export interface ChangeSetReviewProps {
  batch: ImportBatch;
  /** The dry run of the staged changes; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  actions: ImportActions;
  /** The next import waiting for review, if there is one. */
  nextId?: string | null;
  now?: Date;
}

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
  nextId,
  now,
}) => {
  const [batch, setBatch] = useState<ImportBatch>(loadedBatch);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [ticked, setTicked] = useState<Set<string>>(() =>
    initialChangeSelection(initialPreview?.changes ?? []),
  );
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const noticeInView = useAlertInView("change-conflict");
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [businessOpen, setBusinessOpen] = useState(false);
  const [businessError, setBusinessError] = useState<string | null>(null);
  // The business details warning was confirmed on the way to the delete warning.
  const [businessConfirmed, setBusinessConfirmed] = useState(false);
  const [checking, setChecking] = useState(false);
  const resultRef = useRef<HTMLParagraphElement>(null);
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

  const changes = useMemo(() => preview?.changes ?? [], [preview]);
  const plan = useMemo(() => changePlan(changes, ticked), [changes, ticked]);
  const deletes = useMemo(() => tickedDeletes(changes, ticked), [changes, ticked]);
  const business = useMemo(() => tickedBusinessDetails(changes, ticked), [changes, ticked]);

  /** Says what arrived or changed, above the rows, and takes the focus and the page there. */
  const say = (words: string) => {
    setNotice(words);
    noticeInView.show();
  };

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
  const onBusinessConfirm = async () => {
    if (deletes.length > 0) {
      setBusinessOpen(false);
      setBusinessConfirmed(true);
      openDeleteWarning();
      return;
    }
    await commit({ businessDetails: true });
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

  if (batch.status === "committed" || batch.status === "reverted") {
    return (
      <SavedImport
        batch={batch}
        nextId={nextId}
        now={now}
        onUndo={async () => {
          const done = await actions.revert();
          movedByAction.current = true;
          setBatch(done);
        }}
        resultRef={resultRef}
      />
    );
  }

  if (batch.status === "expired" || !preview) {
    return <ClosedImport batch={batch} isJustClosed={batch !== loadedBatch} />;
  }

  const isBusy = committing || checking;
  const isArriving = preview.stillArriving === true;
  const writes = plan.add + plan.edit + plan.delete;
  const kinds = [...new Set(changes.map((c) => c.kind))];
  const hasRows = changes.length > 0 || isArriving;
  const discard = (
    <DiscardImport disabled={isBusy} onDiscard={actions.discard} onDiscarded={setBatch} />
  );
  const header = (
    <>
      <BackLink to="/app/imports">Back to imports</BackLink>
      <PageHeader
        actions={hasRows ? discard : null}
        badge={<ImportStatusBadge batch={batch} />}
        description={changesDescription(changes.length, kinds)}
        title={CHANGES_TITLE}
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

  return (
    <PageBody data-testid="import-review" id="import-review">
      {header}
      <p className={statusLine()} data-testid="import-status" id="import-status">
        {changePlanSentence(plan)} {changesExpiryLine(daysLeft(preview.expiresAt, now))}
      </p>

      {isArriving ? <StillArriving checking={checking} onCheck={() => void checkAgain()} /> : null}
      {error ? null : notice ? (
        <div {...noticeInView.alertProps}>
          <InlineAlert tone="info">{notice}</InlineAlert>
        </div>
      ) : preview.totals.errors > 0 ? (
        <InlineAlert tone="info">{invalidChangesLine(preview.totals.errors)}</InlineAlert>
      ) : null}

      <ReviewSaveArea
        action={
          <Button
            data-testid="import-commit"
            id="import-commit"
            disabled={isBusy || writes === 0 || isArriving}
            onClick={onSave}
            type="button"
          >
            {committing && !deleteOpen && !businessOpen ? "Saving…" : changesCommitLabel(writes)}
          </Button>
        }
        error={error}
        summary={changePlanSentence(plan)}
      >
        <ChangeReviewTable
          changed={changed}
          changes={changes}
          disabled={isBusy}
          onToggle={(ref, checked) =>
            setTicked((prev) => toggleChange(changes, prev, ref, checked))
          }
          onToggleAll={(rows, checked) =>
            setTicked((prev) => toggleAll(changes, prev, rows, checked))
          }
          ticked={ticked}
        />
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

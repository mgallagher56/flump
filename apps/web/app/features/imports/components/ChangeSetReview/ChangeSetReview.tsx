import { ARRIVED, changePlanSentence, NOTHING_TO_REVIEW } from "@flump/copy/importReview";
import { INVOICE_STATUS_WARNING } from "@flump/copy/imports";
import {
  changedSince,
  changesAfterArrival,
  changePlan,
  daysLeft,
  initialChangeSelection,
  keepReadyTicks,
  savesTaxRecords,
  tickedBusinessDetails,
  tickedDeletes,
  tickedInvoiceStatus,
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
import { InvoiceStatusDialog } from "../InvoiceStatusDialog/InvoiceStatusDialog";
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

/** A plan limit refused the save: nothing was written, and unticking some lets the rest save. */
const isPlanLimit = (error: unknown) =>
  error instanceof BackendError && error.code === "plan_limit_reached";

const isImportConflict = (error: unknown) =>
  error instanceof BackendError && error.status === 409 && error.code === "import_conflict";

/**
 * The save button, where focus returns when a warning closes. A warning can open from the one
 * before it, which is gone by the time this one closes, so its own opener cannot take focus back
 * (WCAG 2.4.3).
 */
const commitButton = () => document.getElementById("import-commit");

type Warning = keyof CommitConfirmations;

/**
 * The review, commit and undo flow for a change set (adds, edits and deletes prepared by an AI
 * connection). Nothing is written until the user confirms. The ticked changes that need a warning
 * go through each one in turn: the business details, the invoices to issue or mark as paid, then
 * the deletes. The commit sends a warning's flag only once that warning was confirmed. A commit
 * refused because a record changed writes nothing: the page checks the changes again and marks the
 * ones that changed.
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
  const [warning, setWarning] = useState<Warning | null>(null);
  const [warningError, setWarningError] = useState<string | null>(null);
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
  const invoices = useMemo(() => tickedInvoiceStatus(changes, ticked), [changes, ticked]);
  const warnings: Array<Warning> = [
    ...(business.length > 0 ? (["businessDetails"] as const) : []),
    ...(invoices.length > 0 ? (["invoiceStatus"] as const) : []),
    ...(deletes.length > 0 ? (["deletes"] as const) : []),
  ];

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
    setWarningError(null);
    setNotice(null);
    try {
      const done = await actions.commitChanges(
        tickedRefs(changes, ticked),
        confirm,
        preview?.version,
      );
      movedByAction.current = true;
      setWarning(null);
      setBatch(done);
    } catch (error_) {
      const refusal = arrivalRefusal(error_);
      if (!isImportConflict(error_) && refusal !== "import_changed") {
        // Unticking some is the way on, and the last warning may be about the deletes: say it on the page.
        if (isPlanLimit(error_)) {
          setWarning(null);
          setError(INVOICE_STATUS_WARNING.limit);
          return;
        }
        const message =
          refusal === "import_still_arriving" ? CHANGES_STILL_ARRIVING : CHANGES_COMMIT_ERROR;
        // The error shows in the warning the user confirmed last, which stays open.
        if (warnings.length > 0) {
          setWarningError(message);
        } else {
          setError(message);
        }
        return;
      }
      // Nothing was written. Check every change again and show which ones changed.
      setWarning(null);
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

  /** Goes on past `confirmed`: to the next warning the ticked changes need, or to the save. */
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
            onClick={() => void goOn(null)}
            type="button"
          >
            {committing && warning === null ? "Saving…" : changesCommitLabel(writes)}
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

import {
  commitPlan,
  daysLeft,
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
} from "@flump/finance-engine/imports";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  PageBody,
  PageHeader,
  StatusBadge,
} from "@repo/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { isAreaClosed } from "~/services/backend-error";
import {
  COMMIT_ERROR,
  IMPORT_ARRIVED,
  IMPORT_CHANGED,
  IMPORT_STILL_ARRIVING,
  COMMIT_MORTGAGE_CLOSED,
  commitButtonLabel,
  EXPIRED_BODY,
  EXPIRED_TITLE,
  expiryLine,
  formatDate,
  invalidRowsLine,
  PREVIEW_ERROR,
  planSentence,
  REVERT_ERROR,
  reviewDescription,
  STATUS_LABEL,
  STATUS_TONE,
  savedSentence,
  UNDO_CONFIRM,
  undoneSentence,
} from "../../importCopy";
import { arrivalRefusal } from "../../useImportActions";
import type { ImportActions } from "../../useImportActions";
import { AccountMappingPanel } from "../AccountMappingPanel/AccountMappingPanel";
import { ChangeSetReview } from "../ChangeSetReview/ChangeSetReview";
import { ImportDiffTable } from "../ImportDiffTable/ImportDiffTable";
import { ReviewSaveArea } from "../ReviewSaveArea/ReviewSaveArea";
import { actionsRow, statusLine } from "./ImportReviewPage.styles";

export interface ImportReviewPageProps {
  batch: ImportBatch;
  /** The dry run for the initial account map; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  now?: Date;
}

/** The way back to the list, above the heading in every state (one pattern for every sub-page). */
const BACK_LINK = <BackLink to="/app/imports">Back to imports</BackLink>;

/**
 * The review page of a staged batch. A change set (adds, edits and deletes) has its own flow; an
 * accounts and balances import keeps the flow below.
 */
export const ImportReviewPage: FC<ImportReviewPageProps> = (props) =>
  props.batch.mode === "changes" ? (
    <ChangeSetReview
      actions={props.actions}
      batch={props.batch}
      initialPreview={props.initialPreview}
      now={props.now}
    />
  ) : (
    <BalancesImportReview {...props} />
  );

/**
 * The review, commit and undo flow for a staged import (E17 re-plan PR E). Nothing is written
 * until the user confirms; the commit and the undo run under the web session. Flagged rows (a
 * value already saved in Flump) stay as they are unless ticked.
 */
const BalancesImportReview: FC<ImportReviewPageProps> = ({
  batch: loadedBatch,
  initialPreview,
  existingAccounts,
  actions,
  now,
}) => {
  const [batch, setBatch] = useState<ImportBatch>(loadedBatch);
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
  const resultRef = useRef<HTMLParagraphElement>(null);
  const movedByAction = useRef(false);
  const previewRef = useRef(preview);
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  useEffect(() => setBatch(loadedBatch), [loadedBatch]);

  // After commit or undo the triggering button is gone: move focus to the outcome line.
  useEffect(() => {
    if (movedByAction.current && (batch.status === "committed" || batch.status === "reverted")) {
      movedByAction.current = false;
      resultRef.current?.focus();
    }
  }, [batch.status]);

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
      const done = await actions.commit(map, overwriteKeys(preview.rows, ticked), preview.version);
      movedByAction.current = true;
      setBatch(done);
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
        isAreaClosed(error_) && addsMortgage(preview.accounts, map)
          ? COMMIT_MORTGAGE_CLOSED
          : COMMIT_ERROR,
      );
    } finally {
      setCommitting(false);
    }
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
      setUndoError(REVERT_ERROR);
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
        <PageHeader badge={badge} title="Review import" />
        <EmptyState description={EXPIRED_BODY} id="import-expired" title={EXPIRED_TITLE} />
      </PageBody>
    );
  }

  if (batch.status === "committed" || batch.status === "reverted") {
    const reverted = batch.status === "reverted";
    return (
      <PageBody data-testid="import-review" id="import-review">
        {BACK_LINK}
        <PageHeader badge={badge} title={reverted ? "Import undone" : "Import saved"} />
        {reverted && batch.revertedAt ? (
          <p className={statusLine()}>Undone on {formatDate(batch.revertedAt)}.</p>
        ) : batch.committedAt ? (
          <p className={statusLine()}>Saved on {formatDate(batch.committedAt)}.</p>
        ) : null}
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree. */}
        <p className={statusLine()} id="import-result" ref={resultRef} role="status" tabIndex={-1}>
          {reverted && batch.revert ? undoneSentence(batch.revert) : savedSentence(batch.counts)}
        </p>
        {reverted ? null : (
          <div className={actionsRow()}>
            <Button asChild>
              <Link to="/app/accounts/history">View net worth history</Link>
            </Button>
            <Button
              data-testid="import-undo"
              id="import-undo"
              onClick={() => setUndoOpen(true)}
              type="button"
              variant="secondary"
            >
              Undo import
            </Button>
          </div>
        )}
        <ConfirmDialog
          scope="bulk"
          tone="danger"
          cancelLabel="Cancel"
          confirmLabel="Undo import"
          description={UNDO_CONFIRM}
          error={undoError}
          id="import-undo-dialog"
          onConfirm={onUndo}
          onOpenChange={setUndoOpen}
          open={undoOpen}
          pending={undoing}
          pendingLabel="Undoing…"
          title="Undo this import?"
        />
      </PageBody>
    );
  }

  // Staged, with a preview.
  const p = preview;
  const writes = plan ? plan.new + plan.overwrite : 0;
  return (
    <PageBody data-testid="import-review" id="import-review">
      {BACK_LINK}
      <PageHeader
        badge={badge}
        description={reviewDescription(p.rows.length, p.accounts.length, monthRange(p.rows))}
        title="Review import"
      />
      <p className={statusLine()} data-testid="import-status" id="import-status">
        {loading ? "Updating changes… " : plan ? `${planSentence(plan)} ` : null}
        {expiryLine(daysLeft(p.expiresAt, now))}
      </p>

      {p.totals.errors > 0 ? (
        <InlineAlert tone="info">{invalidRowsLine(p.totals.errors)}</InlineAlert>
      ) : null}

      <AccountMappingPanel
        accounts={p.accounts}
        disabled={committing}
        existing={existingAccounts}
        map={map}
        onChange={(ref, id) => {
          setError(null);
          setMap((m) => ({ ...m, [ref]: id }));
        }}
      />

      <ReviewSaveArea
        action={
          <Button
            data-testid="import-commit"
            id="import-commit"
            disabled={loading || committing || writes === 0 || !isCurrent}
            onClick={() => void onCommit()}
            type="button"
          >
            {committing ? "Saving…" : commitButtonLabel(writes)}
          </Button>
        }
        summary={loading ? "Updating changes…" : plan ? planSentence(plan) : null}
      >
        <ImportDiffTable
          accounts={p.accounts}
          disabled={committing || loading}
          onToggle={(key, checked) =>
            setTicked((prev) => {
              const next = new Set(prev);
              if (checked) {
                next.add(key);
              } else {
                next.delete(key);
              }
              return next;
            })
          }
          rows={p.rows}
          ticked={ticked}
        />

        {error ? (
          <InlineAlert data-testid="import-error" id="import-error" tone="danger">
            {error}
          </InlineAlert>
        ) : null}
      </ReviewSaveArea>
    </PageBody>
  );
};

import { reviewSavedSentence, SAVED_IMPORT } from "@flump/copy/importReview";
import { backToDraftLines } from "@flump/copy/imports";
import { canUndoChanges, partsOf, undoDeadline } from "@flump/finance-engine/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { Button, Card, ConfirmDialog, DataList, PageBody, PageHeader } from "@repo/ui";
import { Fragment, useState } from "react";
import type { FC, Ref } from "react";
import { Link } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import {
  CHANGES_REVERT_ERROR,
  CHANGES_SAVED_TITLE,
  CHANGES_UNDO_CONFIRM,
  CHANGES_UNDO_LABEL,
  CHANGES_UNDO_TITLE,
  CHANGES_UNDONE_TITLE,
  changesUndoneSentence,
  formatDate,
  REVERT_ERROR,
  UNDO_CONFIRM,
  UNDO_EXPIRED_LINE,
  undoneSentence,
} from "../../importCopy";
import { ImportStatusBadge } from "../ImportStatusBadge/ImportStatusBadge";
import { actionsRow, statusLine } from "./SavedImport.styles";

export interface SavedImportProps {
  batch: ImportBatch;
  onUndo: () => Promise<void>;
  /** The next import waiting for review, if there is one. */
  nextId?: string | null;
  /** The outcome sentence, where focus goes after a save or an undo. */
  resultRef: Ref<HTMLParagraphElement>;
  now?: Date;
}

const IMPORT_WORDS = {
  saved: "Import saved",
  undone: "Import undone",
  undo: "Undo import",
  undoTitle: "Undo this import?",
  undoBody: UNDO_CONFIRM,
  undoError: REVERT_ERROR,
};
const CHANGES_WORDS = {
  saved: CHANGES_SAVED_TITLE,
  undone: CHANGES_UNDONE_TITLE,
  undo: CHANGES_UNDO_LABEL,
  undoTitle: CHANGES_UNDO_TITLE,
  undoBody: CHANGES_UNDO_CONFIRM,
  undoError: CHANGES_REVERT_ERROR,
};

const JOINED_WORDS = { ...IMPORT_WORDS, undoBody: SAVED_IMPORT.undoAll };

function outcome(batch: ImportBatch, hasOnlyChanges: boolean): string {
  if (batch.status === "reverted" && batch.revert) {
    return hasOnlyChanges ? changesUndoneSentence(batch.revert) : undoneSentence(batch.revert);
  }
  return reviewSavedSentence(batch);
}

function facts(batch: ImportBatch, undoUntil: Date | null) {
  const { holds, committedAt, revertedAt } = batch;
  const isUndone = batch.status === "reverted";
  const more = holds ? holds.accountCount - holds.accounts.length : 0;
  return [
    committedAt
      ? { id: "saved", label: SAVED_IMPORT.saved, valueDisplay: formatDate(committedAt) }
      : null,
    isUndone && revertedAt
      ? { id: "undone", label: SAVED_IMPORT.undone, valueDisplay: formatDate(revertedAt) }
      : null,
    holds
      ? {
          id: "accounts",
          label: SAVED_IMPORT.accounts,
          valueDisplay: [...holds.accounts, ...(more > 0 ? [`${more} more`] : [])].join(", "),
        }
      : null,
    holds
      ? {
          id: "months",
          label: SAVED_IMPORT.months,
          valueDisplay: SAVED_IMPORT.monthRange(holds.from, holds.to),
        }
      : null,
    !isUndone && undoUntil
      ? {
          id: "undo-until",
          label: SAVED_IMPORT.undoUntil,
          valueDisplay: formatDate(undoUntil.toISOString()),
        }
      : null,
  ].filter((item) => item !== null);
}

/** What a saved or undone import did, how long it can be undone for, and where to go next. */
export const SavedImport: FC<SavedImportProps> = ({ batch, onUndo, nextId, resultRef, now }) => {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parts = partsOf(batch);
  const hasChanges = parts.includes("changes");
  const hasAccounts = parts.includes("accounts");
  const isUndone = batch.status === "reverted";
  const words = hasAccounts ? (hasChanges ? JOINED_WORDS : IMPORT_WORDS) : CHANGES_WORDS;
  // Only an import that holds changes has a last day to undo it.
  const canUndo = !isUndone && (!hasChanges || canUndoChanges(batch.committedAt, now));
  const undoUntil = hasChanges && canUndo ? undoDeadline(batch.committedAt) : null;

  const undo = async () => {
    setPending(true);
    setError(null);
    try {
      await onUndo();
      setOpen(false);
    } catch {
      setError(words.undoError);
    } finally {
      setPending(false);
    }
  };

  return (
    <PageBody data-testid="import-review" id="import-review">
      <BackLink to="/app/imports">Back to imports</BackLink>
      <PageHeader
        badge={<ImportStatusBadge batch={batch} />}
        title={isUndone ? words.undone : words.saved}
      />
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree. */}
      <p className={statusLine()} id="import-result" ref={resultRef} role="status" tabIndex={-1}>
        {outcome(batch, !hasAccounts)}
      </p>
      <Card grain="standard" as="section" aria-label="About this import" padding="md">
        <DataList items={facts(batch, undoUntil)} label="About this import" />
      </Card>
      {!isUndone && !canUndo ? <p className={statusLine()}>{UNDO_EXPIRED_LINE}</p> : null}
      <div className={actionsRow()}>
        {nextId ? (
          <Button asChild>
            <Link data-testid="import-next" id="import-next" to={`/app/imports/${nextId}`}>
              {SAVED_IMPORT.next}
            </Link>
          </Button>
        ) : null}
        {!hasAccounts || isUndone ? null : (
          <Button asChild variant={nextId ? "outline" : undefined}>
            <Link to="/app/accounts/history">{SAVED_IMPORT.history}</Link>
          </Button>
        )}
        {canUndo ? (
          <Button
            data-testid="import-undo"
            id="import-undo"
            onClick={() => setOpen(true)}
            type="button"
            variant="secondary"
          >
            {words.undo}
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        scope="bulk"
        tone="danger"
        cancelLabel="Cancel"
        confirmLabel={words.undo}
        description={
          <>
            {words.undoBody}
            {backToDraftLines(batch.backToDraft ?? []).map((text) => (
              <Fragment key={text}>
                <br />
                <br />
                {text}
              </Fragment>
            ))}
          </>
        }
        error={error}
        id="import-undo-dialog"
        onConfirm={undo}
        onOpenChange={setOpen}
        open={open}
        pending={pending}
        pendingLabel="Undoing…"
        title={words.undoTitle}
      />
    </PageBody>
  );
};

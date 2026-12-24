import {
  ARRIVED,
  importPlanSentence,
  importSaveLabel,
  NOTHING_TO_REVIEW,
} from "@flump/copy/importReview";
import {
  addsMortgage,
  choicesAfterArrival,
  daysLeft,
  importCommit,
  importPlan,
  INITIAL_CHOICES,
  initialAccountMap,
  isPreviewOf,
  losesReplaceTick,
  mapAfterArrival,
  monthRange,
} from "@flump/finance-engine/imports";
import type {
  AccountMap,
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
import { isAreaClosed } from "~/services/backend-error";
import {
  COMMIT_ERROR,
  COMMIT_MORTGAGE_CLOSED,
  expiryLine,
  IMPORT_ARRIVED,
  IMPORT_CHANGED,
  IMPORT_STILL_ARRIVING,
  invalidRowsLine,
  PREVIEW_ERROR,
  reviewDescription,
} from "../../importCopy";
import { arrivalRefusal } from "../../useImportActions";
import type { ImportActions } from "../../useImportActions";
import { AccountsReviewTable } from "../AccountsReviewTable/AccountsReviewTable";
import { ChangeSetReview } from "../ChangeSetReview/ChangeSetReview";
import { ClosedImport } from "../ClosedImport/ClosedImport";
import { DiscardImport } from "../DiscardImport/DiscardImport";
import { FlaggedBalances } from "../FlaggedBalances/FlaggedBalances";
import { ImportStatusBadge } from "../ImportStatusBadge/ImportStatusBadge";
import { ReviewSaveArea } from "../ReviewSaveArea/ReviewSaveArea";
import { SavedImport } from "../SavedImport/SavedImport";
import { StillArriving } from "../StillArriving/StillArriving";
import { statusLine } from "./ImportReviewPage.styles";

export interface ImportReviewPageProps {
  batch: ImportBatch;
  /** The dry run for the initial account map; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  /** The next import waiting for review, if there is one. */
  nextId?: string | null;
  now?: Date;
}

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
      nextId={props.nextId}
      now={props.now}
    />
  ) : (
    <BalancesImportReview {...props} />
  );

/**
 * The review, commit and undo flow for a staged import (E17 re-plan PR E). Nothing is written
 * until the user confirms; the commit and the undo run under the web session. An account or month
 * can be left out, and a row that would replace a value already saved stays out unless ticked.
 */
const BalancesImportReview: FC<ImportReviewPageProps> = ({
  batch: loadedBatch,
  initialPreview,
  existingAccounts,
  actions,
  nextId,
  now,
}) => {
  const [batch, setBatch] = useState<ImportBatch>(loadedBatch);
  const [preview, setPreview] = useState<ImportPreview | null>(initialPreview);
  const [map, setMap] = useState<AccountMap>(() =>
    initialPreview ? initialAccountMap(initialPreview.accounts) : {},
  );
  const [choices, setChoices] = useState<ImportChoices>(INITIAL_CHOICES);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [checking, setChecking] = useState(false);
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

  /** Says what arrived, above the rows, and takes the focus and the page there. */
  const { alertProps: noticeProps, show: showNotice } = useAlertInView("import-notice");
  const say = useCallback(
    (words: string) => {
      setNotice(words);
      showNotice();
    },
    [showNotice],
  );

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

  const showArrived = async (shown: ImportPreview) => {
    try {
      showPreview(shown, await actions.preview(map));
      say(IMPORT_CHANGED);
    } catch {
      setError(PREVIEW_ERROR);
    }
  };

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

  const onCommit = async () => {
    if (!preview) {
      return;
    }
    setCommitting(true);
    setError(null);
    setNotice(null);
    try {
      const done = await actions.commit(importCommit(preview, map, choices), preview.version);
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
        isAreaClosed(error_) &&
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

  if (batch.status === "expired" || !preview || !plan) {
    return <ClosedImport batch={batch} isJustClosed={batch !== loadedBatch} />;
  }

  const isArriving = preview.stillArriving === true;
  const isBusy = committing || checking;
  const hasAccounts = preview.accounts.length > 0 || isArriving;
  const discard = (
    <DiscardImport disabled={isBusy} onDiscard={actions.discard} onDiscarded={setBatch} />
  );
  const header = (
    <>
      <BackLink to="/app/imports">Back to imports</BackLink>
      <PageHeader
        actions={hasAccounts ? discard : null}
        badge={<ImportStatusBadge batch={batch} />}
        description={reviewDescription(
          preview.rows.length,
          preview.accounts.length,
          monthRange(preview.rows),
        )}
        title="Review import"
      />
    </>
  );

  if (!hasAccounts) {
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

  const canSave = plan.new + plan.overwrite + plan.accounts > 0;
  return (
    <PageBody data-testid="import-review" id="import-review">
      {header}
      <p className={statusLine()} data-testid="import-status" id="import-status">
        {loading ? "Updating changes… " : `${importPlanSentence(plan)} `}
        {expiryLine(daysLeft(preview.expiresAt, now))}
      </p>

      {isArriving ? <StillArriving checking={checking} onCheck={() => void checkAgain()} /> : null}
      {notice ? (
        <div {...noticeProps}>
          <InlineAlert tone="info">{notice}</InlineAlert>
        </div>
      ) : null}
      {preview.totals.errors > 0 ? (
        <InlineAlert tone="info">{invalidRowsLine(preview.totals.errors)}</InlineAlert>
      ) : null}

      <ReviewSaveArea
        action={
          <Button
            data-testid="import-commit"
            id="import-commit"
            disabled={loading || isBusy || !canSave || !isCurrent || isArriving}
            onClick={() => void onCommit()}
            type="button"
          >
            {committing ? "Saving…" : importSaveLabel(plan)}
          </Button>
        }
        error={error}
        summary={loading ? "Updating changes…" : importPlanSentence(plan)}
      >
        <FlaggedBalances
          accounts={preview.accounts}
          choices={choices}
          disabled={isBusy || loading}
          onChoices={setChoices}
          rows={preview.rows}
        />
        <AccountsReviewTable
          choices={choices}
          disabled={isBusy || loading}
          existing={existingAccounts}
          isMatchDisabled={isBusy}
          map={map}
          onChoices={setChoices}
          onMatch={(ref, id) => {
            setError(null);
            setNotice(null);
            setMap((m) => ({ ...m, [ref]: id }));
          }}
          preview={preview}
        />
      </ReviewSaveArea>
    </PageBody>
  );
};

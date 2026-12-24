import type { ImportBatch } from "@flump/finance-engine/imports";
import { useState } from "react";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { PHONE } from "../../copy/imports";
import {
  isImportId,
  isImportNotFound,
  useImportActions,
  useImportReviewQuery,
  useImportsQuery,
} from "../../data/imports";
import type { ImportActions, ImportReviewData } from "../../data/imports";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { Offline } from "../Offline/Offline";
import { ClosedImport } from "./ClosedImport";
import { OpenImportReview } from "./OpenImportReview";
import { ReviewScreen } from "./ReviewParts";
import { SavedImport } from "./SavedImport";

export interface ImportReviewProps {
  /** The import's id from `flump://imports/<id>`. Not a UUID is not found, with nothing sent. */
  id: string | undefined;
  /** Nothing here is saved on the phone, so offline it says so and sends nothing. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** Back to the list of imports. */
  onOpenList: () => void;
  /** Opens net worth history, where a saved import's balances show. */
  onOpenHistory: () => void;
  /** Opens another import waiting for review, in place of this one. */
  onOpenNext: (id: string) => void;
  onSaved?: () => void;
  onDiscarded?: () => void;
  /** Injected clock for tests. */
  now?: Date;
}

interface OneImportProps extends Omit<ImportReviewData, "batch"> {
  batch: ImportBatch;
  actions: ImportActions;
  onOpenHistory: () => void;
  onOpenNext?: () => void;
  onSaved?: () => void;
  onDiscarded?: () => void;
  now?: Date;
}

/** One import, in whichever state it is in: waiting for review, saved, undone or cleared. */
function OneImport({
  batch,
  initialPreview,
  existingAccounts,
  actions,
  onOpenHistory,
  onOpenNext,
  onSaved,
  onDiscarded,
  now,
}: OneImportProps) {
  const [acted, setActed] = useState(false);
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
  if (batch.status === "expired" || !initialPreview) {
    return <ClosedImport batch={batch} />;
  }
  return (
    <OpenImportReview
      batch={batch}
      initialPreview={initialPreview}
      existingAccounts={existingAccounts}
      actions={actions}
      onSaved={() => {
        setActed(true);
        onSaved?.();
      }}
      onDiscarded={onDiscarded}
      now={now}
    />
  );
}

/**
 * One import (`flump://imports/<id>`), as web's `/app/imports/<id>`: in whichever state it is in (waiting for review, saved, undone, expired or
 * discarded). The import and its first dry run are read once and held while the screen is open.
 * A failed read is a failure with Try again, and an import that is not there says so with one way
 * back to the list.
 */
export function ImportReview({
  id,
  offline,
  onRetry,
  onSignOut,
  onOpenList,
  onOpenHistory,
  onOpenNext,
  onSaved,
  onDiscarded,
  now,
}: ImportReviewProps) {
  const valid = isImportId(id);
  const query = useImportReviewQuery(valid ? id : "", { enabled: valid && !offline });
  const actions = useImportActions(valid ? id : "");
  // What a saved import held and the next one waiting are in the list, not on the import itself.
  const status = query.data?.batch.status;
  const list = useImportsQuery({
    enabled: !offline && (status === "committed" || status === "reverted"),
  });
  const loading = valid && query.data === undefined && query.error === null;
  const skeleton = useDelayedLoading(loading && !offline);
  if (!valid || isImportNotFound(query.error)) {
    return (
      <ReviewScreen testID="import-not-found">
        <EmptyState
          title={PHONE.notFoundHeading}
          description={PHONE.notFoundBody}
          actions={[{ label: PHONE.backToImports, onPress: onOpenList, testID: "import-back" }]}
          testID="import-not-found-state"
        />
      </ReviewScreen>
    );
  }
  if (offline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  if (query.data === undefined) {
    return (
      <ReviewScreen testID="import-review">
        {query.error !== null ? (
          <ErrorState
            heading={PHONE.reviewLoadErrorHeading}
            body={PHONE.loadErrorBody}
            retryLabel={PHONE.tryAgain}
            testID="import-load-error"
            retryTestID="import-retry"
            onRetry={() => void query.refetch()}
          />
        ) : skeleton ? (
          <Skeleton label={PHONE.loading} testID="import-loading" />
        ) : null}
      </ReviewScreen>
    );
  }
  const { batch, initialPreview, existingAccounts } = query.data;
  const next = list.data?.find((b) => b.status === "staged" && b.batchId !== batch.batchId);
  const holds = list.data?.find((b) => b.batchId === batch.batchId)?.holds ?? null;
  // Keyed by the import, so a different import never inherits another's ticks.
  return (
    <OneImport
      key={batch.batchId}
      batch={{ ...batch, holds: batch.holds ?? holds }}
      initialPreview={initialPreview}
      existingAccounts={existingAccounts}
      actions={actions}
      onOpenHistory={onOpenHistory}
      onOpenNext={next ? () => onOpenNext(next.batchId) : undefined}
      onSaved={onSaved}
      onDiscarded={onDiscarded}
      now={now}
    />
  );
}

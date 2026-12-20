import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { PHONE } from "../../copy/imports";
import {
  isImportId,
  isImportNotFound,
  useImportActions,
  useImportReviewQuery,
} from "../../data/imports";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { Offline } from "../Offline/Offline";
import { BalancesReview } from "./BalancesReview";
import { ChangeSetReview } from "./ChangeSetReview";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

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
  /** Injected clock for tests. */
  now?: Date;
}

/**
 * One import (`flump://imports/<id>`), as web's `/app/imports/<id>`: an accounts and balances
 * import or a change set, in whichever state it is in (waiting for review, saved, undone or
 * expired). The import and its first dry run are read once and held while the screen is open.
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
  now,
}: ImportReviewProps) {
  const valid = isImportId(id);
  const query = useImportReviewQuery(valid ? id : "", { enabled: valid && !offline });
  const actions = useImportActions(valid ? id : "");
  const loading = valid && query.data === undefined && query.error === null;
  const skeleton = useDelayedLoading(loading && !offline);
  if (!valid || isImportNotFound(query.error)) {
    return (
      <Screen edges={EDGES} testID="import-not-found">
        <EmptyState
          title={PHONE.notFoundHeading}
          description={PHONE.notFoundBody}
          actions={[{ label: PHONE.backToImports, onPress: onOpenList, testID: "import-back" }]}
          testID="import-not-found-state"
        />
      </Screen>
    );
  }
  if (offline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  if (query.data === undefined) {
    return (
      <Screen edges={EDGES} testID="import-review">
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
      </Screen>
    );
  }
  const { batch, initialPreview, existingAccounts } = query.data;
  const Review = batch.mode === "changes" ? ChangeSetReview : BalancesReview;
  // Keyed by the import, so a different import never inherits another's ticks.
  return (
    <Review
      key={batch.batchId}
      batch={batch}
      initialPreview={initialPreview}
      existingAccounts={existingAccounts}
      actions={actions}
      onOpenHistory={onOpenHistory}
      now={now}
    />
  );
}

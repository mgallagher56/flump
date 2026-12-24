import { DISCARD_IMPORT } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { Screen } from "../../components/Screen/Screen";
import {
  CHANGES_EXPIRED_BODY,
  CHANGES_EXPIRED_TITLE,
  CHANGES_TITLE,
  EXPIRED_BODY,
  EXPIRED_TITLE,
  REVIEW,
} from "../../copy/imports";
import { REVIEW_EDGES, ReviewHeading, useAnnounceAfterAction } from "./ReviewParts";

/** An import that can no longer be reviewed: it waited too long, or the person discarded it. */
export function ClosedImport({ batch, acted }: { batch: ImportBatch; acted: boolean }) {
  const isChangeSet = batch.mode === "changes";
  const words = batch.discardedAt
    ? { title: DISCARD_IMPORT.doneTitle, body: DISCARD_IMPORT.doneBody }
    : isChangeSet
      ? { title: CHANGES_EXPIRED_TITLE, body: CHANGES_EXPIRED_BODY }
      : { title: EXPIRED_TITLE, body: EXPIRED_BODY };
  useAnnounceAfterAction(words.title, acted);
  return (
    <Screen edges={REVIEW_EDGES} testID="import-review">
      <ReviewHeading title={isChangeSet ? CHANGES_TITLE : REVIEW.title} batch={batch} />
      <EmptyState title={words.title} description={words.body} testID="import-expired" />
    </Screen>
  );
}

import { DISCARD_IMPORT } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { EmptyState, PageBody, PageHeader } from "@repo/ui";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { focusOnMount } from "~/utils/focusOnMount";
import {
  CHANGES_EXPIRED_BODY,
  CHANGES_EXPIRED_TITLE,
  CHANGES_TITLE,
  EXPIRED_BODY,
  EXPIRED_TITLE,
} from "../../importCopy";
import { ImportStatusBadge } from "../ImportStatusBadge/ImportStatusBadge";

export interface ClosedImportProps {
  batch: ImportBatch;
  /** It closed while the page was open, so what became of it takes the focus. */
  isJustClosed?: boolean;
}

/** An import that can no longer be reviewed: it waited too long, or the person discarded it. */
export const ClosedImport: FC<ClosedImportProps> = ({ batch, isJustClosed = false }) => {
  const isChangeSet = batch.mode === "changes";
  const words = batch.discardedAt
    ? { title: DISCARD_IMPORT.doneTitle, body: DISCARD_IMPORT.doneBody }
    : isChangeSet
      ? { title: CHANGES_EXPIRED_TITLE, body: CHANGES_EXPIRED_BODY }
      : { title: EXPIRED_TITLE, body: EXPIRED_BODY };
  return (
    <PageBody data-testid="import-review" id="import-review">
      <BackLink to="/app/imports">Back to imports</BackLink>
      <PageHeader
        badge={<ImportStatusBadge batch={batch} />}
        title={isChangeSet ? CHANGES_TITLE : "Review import"}
      />
      <div ref={isJustClosed ? focusOnMount : undefined} tabIndex={-1}>
        <EmptyState description={words.body} id="import-expired" title={words.title} />
      </div>
    </PageBody>
  );
};

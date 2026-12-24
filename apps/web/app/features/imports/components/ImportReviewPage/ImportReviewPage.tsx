import type { ExistingAccount, ImportBatch, ImportPreview } from "@flump/finance-engine/imports";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { ImportActions } from "../../useImportActions";
import { ClosedImport } from "../ClosedImport/ClosedImport";
import { OpenImportReview } from "../OpenImportReview/OpenImportReview";
import { SavedImport } from "../SavedImport/SavedImport";

export interface ImportReviewPageProps {
  batch: ImportBatch;
  /** The dry run for the suggested choices; null when the batch is no longer open. */
  initialPreview: ImportPreview | null;
  existingAccounts: ReadonlyArray<ExistingAccount>;
  actions: ImportActions;
  /** The next import waiting for review, if there is one. */
  nextId?: string | null;
  now?: Date;
}

/** One import, in whichever state it is in: waiting for review, saved, undone or cleared. */
export const ImportReviewPage: FC<ImportReviewPageProps> = ({
  batch: loadedBatch,
  initialPreview,
  existingAccounts,
  actions,
  nextId,
  now,
}) => {
  const [batch, setBatch] = useState<ImportBatch>(loadedBatch);
  const [loaded, setLoaded] = useState(loadedBatch);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const movedByAction = useRef(false);

  if (loaded !== loadedBatch) {
    setLoaded(loadedBatch);
    setBatch(loadedBatch);
  }

  useEffect(() => {
    if (movedByAction.current && (batch.status === "committed" || batch.status === "reverted")) {
      movedByAction.current = false;
      resultRef.current?.focus();
    }
  }, [batch.status]);

  const showOutcome = (done: ImportBatch) => {
    movedByAction.current = true;
    setBatch(done);
  };

  if (batch.status === "committed" || batch.status === "reverted") {
    return (
      <SavedImport
        batch={batch}
        nextId={nextId}
        now={now}
        onUndo={async () => showOutcome(await actions.revert())}
        resultRef={resultRef}
      />
    );
  }
  if (batch.status === "expired" || !initialPreview) {
    return <ClosedImport batch={batch} isJustClosed={batch !== loadedBatch} />;
  }
  return (
    <OpenImportReview
      actions={actions}
      batch={batch}
      existingAccounts={existingAccounts}
      initialPreview={initialPreview}
      now={now}
      onDiscarded={setBatch}
      onSaved={showOutcome}
    />
  );
};

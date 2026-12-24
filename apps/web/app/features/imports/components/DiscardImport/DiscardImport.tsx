import { DISCARD_IMPORT } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { Button, ConfirmDialog, VisuallyHidden } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";

export interface DiscardImportProps {
  onDiscard: () => Promise<ImportBatch>;
  onDiscarded?: (batch: ImportBatch) => void;
  disabled?: boolean;
  /**
   * In a list: which import the button is for, read after "Discard" by assistive technology, and
   * the element that takes the focus once it is discarded, as the button then goes.
   */
  of?: { id: string; name: string; focusAfterId: string };
}

/** Drops a waiting import without saving any of it, once the person confirms. */
export const DiscardImport: FC<DiscardImportProps> = ({
  onDiscard,
  onDiscarded,
  disabled = false,
  of,
}) => {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDiscarded, setIsDiscarded] = useState(false);

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      const batch = await onDiscard();
      setIsDiscarded(true);
      setOpen(false);
      onDiscarded?.(batch);
    } catch {
      setError(DISCARD_IMPORT.failed);
    } finally {
      setPending(false);
    }
  };

  const id = of ? `import-discard-${of.id}` : "import-discard";
  return (
    <>
      {of && isDiscarded ? null : (
        <Button
          data-testid={id}
          disabled={disabled}
          id={id}
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          size={of ? "sm" : undefined}
          type="button"
          variant="outline"
        >
          {DISCARD_IMPORT.action}
          {of ? <VisuallyHidden>{` ${of.name}`}</VisuallyHidden> : null}
        </Button>
      )}
      <ConfirmDialog
        cancelLabel={DISCARD_IMPORT.cancel}
        confirmLabel={DISCARD_IMPORT.confirm}
        description={DISCARD_IMPORT.body}
        error={error}
        id={`${id}-dialog`}
        onConfirm={confirm}
        onOpenChange={setOpen}
        open={open}
        pending={pending}
        pendingLabel="Discarding…"
        returnFocusTo={of ? () => document.getElementById(of.focusAfterId) : undefined}
        scope="bulk"
        title={DISCARD_IMPORT.heading}
        tone="danger"
      />
    </>
  );
};

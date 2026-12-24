import { DISCARD_IMPORT } from "@flump/copy/imports";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { Button } from "../Button/Button";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";

export interface DiscardImportProps {
  onDiscard: () => Promise<void>;
  /** Saving: the button takes no press. */
  disabled?: boolean;
  /** In a list: which import it discards, for a screen reader. */
  name?: string;
  /** Defaults to "import-discard". */
  testID?: string;
}

/** Drops a waiting import without saving any of it, once the person confirms, and says so aloud. */
export function DiscardImport({
  onDiscard,
  disabled = false,
  name,
  testID = "import-discard",
}: DiscardImportProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setIsOpen(false);
    setIsPending(true);
    setError(null);
    try {
      await onDiscard();
      AccessibilityInfo.announceForAccessibility(
        name ? `${DISCARD_IMPORT.doneTitle}: ${name}` : DISCARD_IMPORT.doneTitle,
      );
    } catch {
      setError(DISCARD_IMPORT.failed);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <Button
        label={DISCARD_IMPORT.action}
        accessibilityLabel={name ? `${DISCARD_IMPORT.action} ${name}` : undefined}
        variant="outline"
        pending={isPending}
        disabled={disabled || isPending}
        testID={testID}
        onPress={() => setIsOpen(true)}
      />
      <ConfirmDialog
        visible={isOpen}
        title={DISCARD_IMPORT.heading}
        message={DISCARD_IMPORT.body}
        confirmLabel={DISCARD_IMPORT.confirm}
        cancelLabel={DISCARD_IMPORT.cancel}
        onConfirm={() => void confirm()}
        onCancel={() => setIsOpen(false)}
      />
    </>
  );
}

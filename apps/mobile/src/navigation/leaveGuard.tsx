import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog/ConfirmDialog";
import { DISCARD } from "../copy/forms";

export function LeaveGuard({ unsaved }: { unsaved: boolean }) {
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState<{ repeat: () => void } | null>(null);
  usePreventRemove(unsaved && !leaving, ({ repeat }) => setHeld({ repeat }));
  return (
    <ConfirmDialog
      visible={held !== null}
      title={DISCARD.title}
      message={DISCARD.message}
      confirmLabel={DISCARD.confirm}
      cancelLabel={DISCARD.cancel}
      onConfirm={() => {
        setHeld(null);
        setLeaving(true);
        held?.repeat();
      }}
      onCancel={() => setHeld(null)}
    />
  );
}

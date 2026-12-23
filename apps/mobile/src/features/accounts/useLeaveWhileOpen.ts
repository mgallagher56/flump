import type { AddKey } from "@flump/finance-engine/account-form";
import { useCallback, useEffect, useRef, useState } from "react";

interface LeaveForm {
  onSaved: (notice?: string) => void;
  onDeleted: () => void;
}

/** The form opened last for each key an add is saved with, on screen or not. */
const latestForms = new WeakMap<AddKey, object>();

/**
 * The account forms' ways out, for a form that may be left before its save or delete is answered:
 * leaving again then would close whatever page is showing by that time. A notice still goes
 * through, as it says what the save left out. `isLatest`: no other form for the same `addKey`
 * has opened since, so the person can still be told what an add did. Null for an edit.
 */
export function useLeaveWhileOpen(
  { onSaved, onDeleted }: LeaveForm,
  addKey: AddKey | null,
): LeaveForm & { isLatest: () => boolean } {
  const [self] = useState(() => ({}));
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    if (addKey) {
      latestForms.set(addKey, self);
    }
    return () => {
      open.current = false;
    };
  }, [self, addKey]);
  return {
    isLatest: useCallback(
      () => addKey !== null && latestForms.get(addKey) === self,
      [self, addKey],
    ),
    onSaved: useCallback(
      (...notice) => {
        if (open.current || notice[0]) {
          onSaved(...notice);
        }
      },
      [onSaved],
    ),
    onDeleted: useCallback(() => {
      if (open.current) {
        onDeleted();
      }
    }, [onDeleted]),
  };
}

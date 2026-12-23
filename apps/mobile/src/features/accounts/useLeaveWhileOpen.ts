import { useCallback, useEffect, useRef, useState } from "react";

interface LeaveForm {
  onSaved: (notice?: string) => void;
  onDeleted: () => void;
}

/** The account or home form opened last, on screen or not. */
let latestForm: object | null = null;

/**
 * The account forms' ways out, for a form that may be left before its save or delete is answered:
 * leaving again then would close whatever page is showing by that time. A notice still goes
 * through, as it says what the save left out. `isLatest`: no other form has opened since, so the
 * person can still be told what an add did.
 */
export function useLeaveWhileOpen({
  onSaved,
  onDeleted,
}: LeaveForm): LeaveForm & { isLatest: () => boolean } {
  const [self] = useState(() => ({}));
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    latestForm = self;
    return () => {
      open.current = false;
    };
  }, [self]);
  return {
    isLatest: useCallback(() => latestForm === self, [self]),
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

import { useCallback, useEffect, useRef } from "react";

interface LeaveForm {
  onSaved: (notice?: string) => void;
  onDeleted: () => void;
}

/**
 * The account forms' ways out, for a form that may be left before its save or delete is answered:
 * leaving again then would close whatever page is showing by that time. A notice still goes
 * through, as it says what the save left out.
 */
export function useLeaveWhileOpen({ onSaved, onDeleted }: LeaveForm): LeaveForm {
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return {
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

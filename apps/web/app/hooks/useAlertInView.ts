import { useCallback, useEffect, useState } from "react";

/**
 * The one line a pop-up shows when its main button is pressed too soon and no single box is at
 * fault ("Select at least one record to copy."). `show` turns the line on and moves to it, so it
 * is never left out of sight above the held buttons. Give the alert `alertProps`.
 */
export function useAlertInView(id: string): {
  alertProps: { id: string; "data-testid": string; tabIndex: -1 };
  isShown: boolean;
  show: () => void;
  reset: () => void;
} {
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries > 0) {
      document.getElementById(id)?.focus();
    }
  }, [id, tries]);
  const show = useCallback(() => setTries((n) => n + 1), []);
  const reset = useCallback(() => setTries(0), []);
  return {
    alertProps: { id, "data-testid": id, tabIndex: -1 },
    isShown: tries > 0,
    show,
    reset,
  };
}

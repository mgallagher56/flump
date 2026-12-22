import { useEffect, useRef } from "react";

/**
 * Keeps the keyboard's place when a receipt is chosen or removed, as the button that had the focus
 * goes. Call what it returns with where the focus belongs, just before `filename` changes.
 */
export function useReceiptFocus(idPrefix: string, filename: string | null) {
  const next = useRef<"remove" | "upload" | null>(null);
  useEffect(() => {
    const target = next.current;
    next.current = null;
    if (target) {
      document.getElementById(`${idPrefix}-${target}`)?.focus();
    }
  }, [idPrefix, filename]);
  return (target: "remove" | "upload") => {
    next.current = target;
  };
}

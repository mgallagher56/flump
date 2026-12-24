import { useEffect, useRef } from "react";

/**
 * The ref of an element to bring back into view once `isPending` ends. A save can add lines above
 * the form it was pressed in. Chrome holds the reader's place when that happens, but a browser
 * without scroll anchoring lets the button and its message slide off the screen.
 */
export function useStayInView<T extends HTMLElement>(isPending: boolean) {
  const element = useRef<T>(null);
  const wasPending = useRef(isPending);
  useEffect(() => {
    if (wasPending.current && !isPending) {
      element.current?.scrollIntoView?.({ block: "nearest" });
    }
    wasPending.current = isPending;
  }, [isPending]);
  return element;
}

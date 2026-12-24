import { useEffect, useRef } from "react";

/**
 * The ref of an element to bring back into view once `isPending` ends. A save can add lines above
 * the form it was pressed in. Chrome holds the reader's place when that happens, but a browser
 * without scroll anchoring lets the button and its message slide off the screen. A reader who
 * scrolls while the save runs has moved on, so the page is left where they put it.
 */
export function useStayInView<T extends HTMLElement>(isPending: boolean) {
  const element = useRef<T>(null);
  const wasPending = useRef(isPending);
  const pressedAt = useRef(0);
  useEffect(() => {
    if (!wasPending.current && isPending) {
      pressedAt.current = window.scrollY;
    }
    if (wasPending.current && !isPending && window.scrollY === pressedAt.current) {
      element.current?.scrollIntoView?.({ block: "nearest" });
    }
    wasPending.current = isPending;
  }, [isPending]);
  return element;
}

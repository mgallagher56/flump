import { useEffect } from "react";
import type { RefObject } from "react";

/** Moves focus to `target` each time `signal` changes to something other than false, null, 0 or "". */
export function useFocusWhen(
  target: RefObject<HTMLElement | null>,
  signal: unknown,
  { preventScroll = false }: FocusOptions = {},
): void {
  useEffect(() => {
    if (signal) {
      target.current?.focus({ preventScroll });
    }
  }, [target, signal, preventScroll]);
}

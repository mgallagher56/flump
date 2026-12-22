import { useCallback, useEffect, useRef, useState } from "react";

/** Movement smaller than this is a resting finger, not a scroll. */
const MIN_TRAVEL = 6;
/** How long the page holds still before the scroll counts as over. */
const SETTLE_MS = 250;

/**
 * Whether the page is being scrolled down, from the places it reports: false again as soon as it
 * turns upwards, and once it has held still for a quarter of a second (web's `useScrollingDown`).
 * The bounce past the top never counts.
 */
export function useScrollingDown(): { down: boolean; onScroll: (y: number) => void } {
  const [down, setDown] = useState(false);
  const from = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onScroll = useCallback((y: number) => {
    const at = Math.max(0, y);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // The next scroll may be another page's: it starts from wherever that page is.
      from.current = null;
      setDown(false);
    }, SETTLE_MS);
    if (from.current === null) {
      from.current = at;
      return;
    }
    if (Math.abs(at - from.current) < MIN_TRAVEL) {
      return;
    }
    setDown(at > from.current);
    from.current = at;
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { down, onScroll };
}

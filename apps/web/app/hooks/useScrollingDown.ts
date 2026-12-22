import { useEffect, useState } from "react";

/** Movement smaller than this is a resting finger, not a scroll. */
const MIN_TRAVEL_PX = 6;
/** How long the page holds still before the scroll counts as over. */
const SETTLE_MS = 250;

/**
 * True while the window is being scrolled down the page: false again as soon as it turns upwards,
 * and once it has held still for a quarter of a second. A bounce past the top never counts.
 */
export function useScrollingDown(): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let from = window.scrollY;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const at = Math.max(0, window.scrollY);
      clearTimeout(timer);
      timer = setTimeout(() => setDown(false), SETTLE_MS);
      if (Math.abs(at - from) < MIN_TRAVEL_PX) {
        return;
      }
      setDown(at > from);
      from = at;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);
  return down;
}

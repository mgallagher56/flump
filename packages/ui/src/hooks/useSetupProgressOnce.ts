import { durations } from "@flump/tokens/native";
import { useRef, useState } from "react";
import { useHydratingRender } from "./useHydratingRender";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

/** The steps done when the dashboard was last seen, in memory until the page is next loaded. */
let seenStepCount: number | null = null;

export const getStoredStepCount = (): number | null => seenStepCount;
export const storeStepCount = (count: number): void => {
  seenStepCount = count;
};
export const clearStoredStepCount = (): void => {
  seenStepCount = null;
};

export interface UseSetupProgressOnceResult {
  /** The value to pass to the progress bar/ring. Transitions from old to new value on step completion. */
  currentValue: number;
  /** Whether the transition is actively running. */
  isAnimating: boolean;
}

/**
 * E17 Demo 4: Setup progress fills.
 * Tokens: `slow` (320ms), `standard`.
 * Plays once, the first time the dashboard is seen after a step is done. Never on later visits.
 * Reduced motion: The ring/bar is drawn at its new length immediately.
 * Server-rendered pages: the server HTML already shows the new length, so the first view after
 * hydration keeps it and records it as seen; the fill plays only on a client mount.
 */
export function useSetupProgressOnce(doneCount: number): UseSetupProgressOnceResult {
  const reducedMotion = usePrefersReducedMotion();
  const [currentValue, setCurrentValue] = useState(doneCount);
  const [isAnimating, setIsAnimating] = useState(false);
  // Read once: a hydrating first render keeps the server-painted length instead of replaying.
  const hydrating = useHydratingRender();
  const hydratedFromServer = useRef(hydrating);

  // A layout effect, so the ring moves back to the stored count before the first paint (no full
  // ring, then a replay from the old length).
  useIsomorphicLayoutEffect(() => {
    const stored = getStoredStepCount();
    const fromServer = hydratedFromServer.current;
    hydratedFromServer.current = false;

    if (fromServer || stored === null || doneCount <= stored || reducedMotion) {
      // Hydrating server HTML, first visit, no new step, or reduced motion: drawn at its new
      // length at once.
      storeStepCount(doneCount);
      setCurrentValue(doneCount);
      setIsAnimating(false);
      return;
    }

    // A step was done since the last view: fill from the stored count to the new one.
    setCurrentValue(stored);
    setIsAnimating(true);

    const frame = requestAnimationFrame(() => {
      setCurrentValue(doneCount);
    });

    // The count is saved only once the fill has played, so a re-run of this effect (StrictMode, or
    // reduced motion resolving after hydration) still sees the old count and never strands the ring.
    const timer = setTimeout(() => {
      storeStepCount(doneCount);
      setIsAnimating(false);
    }, durations.slow);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      setCurrentValue(doneCount);
      setIsAnimating(false);
    };
  }, [doneCount, reducedMotion]);

  return { currentValue, isAnimating };
}

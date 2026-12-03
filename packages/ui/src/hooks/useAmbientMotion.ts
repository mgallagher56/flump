import { useEffect, useState } from "react";
import type { RefObject } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * Whether ambient motion (the orbs' slow drift, `durations.drift`; STYLE-GUIDE 11.1, UX-GUIDELINES
 * AT1) may run for the element in `target`. True only while all four hold:
 *
 * - the device does not ask for reduced motion;
 * - the person has not paused motion on the page (`data-motion="reduce"` on `<html>`, set by the
 *   header's Pause motion button and kept on the device; `usePrefersReducedMotion` folds both in);
 * - the element is on screen (IntersectionObserver);
 * - the tab is showing (`visibilitychange`).
 *
 * Still on the server and on the first client render, so hydration never starts a move. Nothing is
 * observed while reduced motion holds, so a still page does no work at all.
 */
export function useAmbientMotion(target: RefObject<Element | null>): boolean {
  const reduced = usePrefersReducedMotion();
  const [onScreen, setOnScreen] = useState(false);
  const [tabShowing, setTabShowing] = useState(true);

  useEffect(() => {
    const element = target.current;
    if (reduced || !element) {
      setOnScreen(false);
      return;
    }
    const readTab = () => setTabShowing(document.visibilityState !== "hidden");
    readTab();
    document.addEventListener("visibilitychange", readTab);
    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === "undefined") {
      setOnScreen(true);
    } else {
      observer = new IntersectionObserver((entries) => {
        const last = entries[entries.length - 1];
        if (last) {
          setOnScreen(last.isIntersecting);
        }
      });
      observer.observe(element);
    }
    return () => {
      document.removeEventListener("visibilitychange", readTab);
      observer?.disconnect();
    };
  }, [reduced, target]);

  return !reduced && onScreen && tabShowing;
}

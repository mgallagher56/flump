import { usePrefersReducedMotion } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { MouseEvent } from "react";
import { moveToSection } from "./moveToSection";

/** Whether a press is a plain left click, which the page handles: modified clicks keep the browser's. */
const plainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * A click handler for a link to a band on the same home page (`#start`): it moves there as the
 * section control does (`moveToSection`), smooth unless motion is reduced, held while the page
 * settles, with focus on the band's heading. A modified click, or a link whose band is not on the
 * page, is left to the browser; without JavaScript the link is the browser's own jump. A home-only
 * hook, so the shared call to action (`LitCtas`), which the area pages load first, carries none of
 * this (MK12).
 */
export function useMoveToSectionClick(): (event: MouseEvent<HTMLAnchorElement>) => void {
  const reduced = usePrefersReducedMotion();
  /** Ends the hold of the last move, if one is still held. */
  const finishRef = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => finishRef.current?.(), []);
  return (event) => {
    const href = event.currentTarget.getAttribute("href") ?? "";
    const band = href.startsWith("#") ? document.getElementById(href.slice(1)) : null;
    if (!band || !plainClick(event)) {
      return;
    }
    event.preventDefault();
    finishRef.current?.();
    finishRef.current = moveToSection(band, {
      reduced,
      onRelease: () => {
        finishRef.current = undefined;
      },
    });
  };
}

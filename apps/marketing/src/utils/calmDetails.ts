import { marketingMs, usePrefersReducedMotion } from "@repo/ui";
import { useEffect } from "react";
import type { RefObject } from "react";
import { useStillMotion } from "../context/StillMotionContext";

/** `easings.marketing.calmInOut`, read from its CSS variable for the Web Animations API. */
const easing = () =>
  getComputedStyle(document.documentElement)
    .getPropertyValue("--easings-marketing-calm-in-out")
    .trim() || "ease-in-out";

/**
 * Opens or closes a line's panel to its height on time, instead of jumping (the approved features
 * prototype). Returns false when it cannot animate, so the `details` toggles itself.
 */
export function toggleLine(details: HTMLDetailsElement): boolean {
  const content = details.querySelector<HTMLElement>("[data-line-panel]");
  if (!content || typeof content.animate !== "function") {
    return false;
  }
  const options = { duration: marketingMs("disclosure"), easing: easing() };
  for (const running of content.getAnimations()) {
    running.cancel();
  }
  // Open, or opening: close. Closed, or closing (a cancelled closing never finishes): open.
  if (!details.open || details.dataset.state === "closed") {
    details.dataset.state = "open";
    details.open = true;
    content.animate(
      [
        { height: "0px", opacity: 0 },
        { height: `${content.scrollHeight}px`, opacity: 1 },
      ],
      options,
    );
  } else {
    details.dataset.state = "closed";
    const closing = content.animate(
      [
        { height: `${content.offsetHeight}px`, opacity: 1 },
        { height: "0px", opacity: 0 },
      ],
      options,
    );
    closing.onfinish = () => {
      details.open = false;
      delete details.dataset.state;
    };
  }
  return true;
}

/**
 * Animates a native `details` (its content marked `data-line-panel`) when motion is welcome. The
 * summary is the element's own button, so its click also fires from the keyboard. With reduced
 * motion, or on a still page (a story showing the rest state), it opens and shuts at once.
 */
export function useCalmDetails(ref: RefObject<HTMLDetailsElement | null>): void {
  const prefersReduced = usePrefersReducedMotion();
  const still = useStillMotion();
  const reduced = prefersReduced || still;
  useEffect(() => {
    const details = ref.current;
    const summary = details?.querySelector("summary");
    if (reduced || !details || !summary) {
      return;
    }
    const onClick = (event: Event) => {
      if (toggleLine(details)) {
        event.preventDefault();
      }
    };
    summary.addEventListener("click", onClick);
    return () => summary.removeEventListener("click", onClick);
  }, [ref, reduced]);
}

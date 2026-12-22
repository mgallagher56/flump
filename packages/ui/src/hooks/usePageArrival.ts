import { durations, easings } from "@flump/tokens/native";
import { useRef } from "react";
import type { RefObject } from "react";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { isReducedMotion } from "./usePrefersReducedMotion";

const TIMING: KeyframeAnimationOptions = {
  duration: durations.base,
  easing: `cubic-bezier(${easings.standard.join(", ")})`,
};

/**
 * Fades a new page in when a link is followed inside the app, over `base` (STYLE-GUIDE 11.1).
 *
 * It fades the live page. The browser's view transitions are not used for this: they draw pictures
 * of the page, and until those go a tap on what they cover is lost, the menu button included.
 *
 * `page` is the page's route, so a tab, a filter, a refetch and a move between two accounts fade
 * nothing. Nor does the first page, or any page with reduced motion.
 */
export function usePageArrival(
  main: RefObject<HTMLElement | null>,
  page: string | undefined,
): void {
  const last = useRef(page);

  useIsomorphicLayoutEffect(() => {
    if (last.current === page) {
      return;
    }
    last.current = page;
    if (typeof main.current?.animate === "function" && !isReducedMotion()) {
      main.current.animate([{ opacity: 0 }, { opacity: 1 }], TIMING);
    }
  }, [main, page]);
}

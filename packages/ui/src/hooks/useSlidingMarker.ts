import { durations, easings } from "@flump/tokens/native";
import { useRef } from "react";
import type { RefObject } from "react";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { isReducedMotion } from "./usePrefersReducedMotion";

const EASING = `cubic-bezier(${easings.standard.join(", ")})`;

/** Where the marker is drawn, in pixels from the track's top left corner. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface Slide {
  readonly from: Box;
  readonly to: Box;
  readonly animation: Animation;
}

const boxIn = (track: HTMLElement, item: Element): Box => {
  const outer = track.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  return {
    x: inner.left - outer.left,
    y: inner.top - outer.top,
    width: inner.width,
    height: inner.height,
  };
};

const between = (from: number, to: number, progress: number): number =>
  from + (to - from) * progress;

/** Where a slide has got to, or undefined once it has landed (its item is then the place). */
const reached = (slide: Slide | null): Box | undefined => {
  if (slide?.animation.playState !== "running") {
    return undefined;
  }
  const progress = slide.animation.effect?.getComputedTiming().progress ?? 1;
  const { from, to } = slide;
  return {
    x: between(from.x, to.x, progress),
    y: between(from.y, to.y, progress),
    width: between(from.width, to.width, progress),
    height: between(from.height, to.height, progress),
  };
};

export interface SlidingMarkerOptions {
  /** Finds the current item inside the track, for example `[aria-current="page"]`. */
  selector: string;
  /** The current choice. The marker slides when it changes. */
  current: string | null | undefined;
}

/**
 * Slides the marker behind the current item of a set (a tab, a segment, a link in the top bar) from
 * the item that was current before, over `base` with `standard` easing (STYLE-GUIDE 11.1), so all
 * of them move at one speed.
 *
 * The marker is the current item's own `::before`, drawn by its recipe. At rest there is nothing to
 * measure: the server's page, a resize and larger text all draw it in the right place without
 * script. This hook only plays the trip from the old place to the new one. The set's recipe gives
 * the track `isolation: isolate` (or a z-index) and the marker `zIndex: -1`, so it passes under the
 * words of the items between.
 *
 * Nothing moves on first view, or with reduced motion. A choice made part-way starts from where the
 * marker has got to.
 */
export function useSlidingMarker(
  track: RefObject<HTMLElement | null>,
  { selector, current }: SlidingMarkerOptions,
): void {
  const item = useRef<Element | null>(null);
  const slide = useRef<Slide | null>(null);

  useIsomorphicLayoutEffect(() => {
    const root = track.current;
    const next = root?.querySelector(selector) ?? null;
    const last = item.current;
    item.current = next;
    if (!root || !next || !last || next === last || !root.contains(last)) {
      return;
    }
    const from = reached(slide.current) ?? boxIn(root, last);
    slide.current = null;
    // An item hidden at this width has no box to leave from or arrive at.
    if (typeof next.animate !== "function" || isReducedMotion() || from.width === 0) {
      return;
    }
    const to = boxIn(root, next);
    if (to.width === 0) {
      return;
    }
    const animation = next.animate(
      [
        {
          transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`,
          width: `${from.width}px`,
          height: `${from.height}px`,
        },
        { transform: "translate(0px, 0px)", width: `${to.width}px`, height: `${to.height}px` },
      ],
      { duration: durations.base, easing: EASING, pseudoElement: "::before" },
    );
    slide.current = { from, to, animation };
  }, [track, selector, current]);
}

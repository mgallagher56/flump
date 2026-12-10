import { useEffect, useState } from "react";
import type { RefObject } from "react";

export interface ScrollEdges {
  /** The content is taller than the box, so the box scrolls. */
  overflows: boolean;
  /** Content is hidden above the visible part. */
  moreAbove: boolean;
  /** Content is hidden below the visible part. */
  moreBelow: boolean;
}

const NONE: ScrollEdges = { overflows: false, moreAbove: false, moreBelow: false };

/** Within a pixel counts as at the edge (zoom gives fractional scroll positions). */
const SLACK = 1;

const measure = (el: HTMLElement): ScrollEdges => {
  const overflows = el.scrollHeight > el.clientHeight + SLACK;
  if (!overflows) {
    return NONE;
  }
  return {
    overflows,
    moreAbove: el.scrollTop > SLACK,
    moreBelow: el.scrollTop + el.clientHeight < el.scrollHeight - SLACK,
  };
};

const same = (a: ScrollEdges, b: ScrollEdges) =>
  a.overflows === b.overflows && a.moreAbove === b.moreAbove && a.moreBelow === b.moreBelow;

/**
 * Whether a scroll box overflows and which of its edges hide content, kept current as it scrolls,
 * resizes or its content changes. A box that scrolls must then be reachable by keyboard (WCAG
 * 2.1.1, axe scrollable-region-focusable), and its hidden edges can be shown.
 */
export const useScrollEdges = (ref: RefObject<HTMLElement | null>): ScrollEdges => {
  const [edges, setEdges] = useState<ScrollEdges>(NONE);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const update = () => {
      const next = measure(el);
      setEdges((prev) => (same(prev, next) ? prev : next));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    if (typeof ResizeObserver === "undefined") {
      return () => el.removeEventListener("scroll", update);
    }
    // The box resizes with the viewport; its content grows and shrinks as rows come and go.
    const resize = new ResizeObserver(update);
    resize.observe(el);
    const observeChildren = () => {
      for (const child of Array.from(el.children)) {
        resize.observe(child);
      }
    };
    observeChildren();
    const mutations =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            observeChildren();
            update();
          });
    mutations?.observe(el, { childList: true, subtree: true });
    return () => {
      el.removeEventListener("scroll", update);
      resize.disconnect();
      mutations?.disconnect();
    };
  }, [ref]);

  return edges;
};

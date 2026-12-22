import { useRef, useState } from "react";
import type { RefObject } from "react";
import { useHydratingRender } from "./useHydratingRender";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

/** `waiting`: held at the start until it is on screen. Undefined: drawn, with nothing to play. */
export type DrawStage = "waiting" | "drawing" | undefined;

/**
 * The charts already drawn, until the app is next loaded. In memory only: a chart's name can hold
 * an account's, which must not reach browser storage.
 */
const drawn = new Set<string>();

/** For tests: every chart is new again. */
export const forgetDrawnCharts = (): void => drawn.clear();

/** How much of the drawing must be on screen before it plays. */
const IN_VIEW = 0.25;

/**
 * Draws a chart in the first time it is seen in a visit (STYLE-GUIDE 11.1, UX-GUIDELINES AT2). Put
 * the stage on `root` as `data-draw`; the recipe plays the marks' animation from it.
 *
 * It plays once: a refetch, a return to the page or a slider redraws the chart at its new figures
 * at once, and moving a slider part-way through finishes the draw. A server-rendered first load and
 * reduced motion show it drawn from the start.
 */
export function useDrawOnce(
  root: RefObject<HTMLElement | null>,
  /** Names the chart for the visit. Read once: a title that changes with a slider is one chart. */
  key: string,
  /** False while there is no chart to draw (too few points). */
  enabled = true,
): DrawStage {
  const reducedMotion = usePrefersReducedMotion();
  const [stage, setStage] = useState<DrawStage>(undefined);
  const hydratedFromServer = useRef(useHydratingRender());
  const over = useRef(false);
  const [name] = useState(key);

  // A layout effect, so a chart is never painted whole and then drawn again from the start.
  useIsomorphicLayoutEffect(() => {
    const node = root.current;
    if (!enabled || !node || over.current) {
      return;
    }
    if (hydratedFromServer.current) {
      drawn.add(name);
    }
    if (reducedMotion || drawn.has(name) || typeof IntersectionObserver === "undefined") {
      over.current = true;
      return;
    }

    let drawing = false;
    setStage("waiting");
    const observer = new IntersectionObserver(
      (entries) => {
        if (!drawing && entries.some((entry) => entry.isIntersecting)) {
          drawing = true;
          observer.disconnect();
          setStage("drawing");
        }
      },
      { threshold: IN_VIEW },
    );
    observer.observe(node);
    const finish = () => {
      if (drawing) {
        over.current = true;
        drawn.add(name);
        setStage(undefined);
      }
    };
    node.addEventListener("animationend", finish);
    // A slider or a field that redraws the chart: its new figures show at once. Capture, so this
    // runs before React redraws the chart.
    document.addEventListener("input", finish, true);
    return () => {
      observer.disconnect();
      node.removeEventListener("animationend", finish);
      document.removeEventListener("input", finish, true);
      setStage(undefined);
    };
  }, [root, name, enabled, reducedMotion]);

  return stage;
}

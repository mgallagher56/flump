import { durations, easings } from "@flump/tokens/native";
import { useRef } from "react";
import type { RefObject } from "react";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { isReducedMotion } from "./usePrefersReducedMotion";

const EASING = `cubic-bezier(${easings.standard.join(", ")})`;

/**
 * An account is added or deleted from a dialog that is still leaving when the list changes. The
 * rows wait for it, held where they were, so the change is not over before it can be seen.
 */
const timing = (): KeyframeAnimationOptions => ({
  duration: durations.slow,
  easing: EASING,
  delay: document.querySelector('[role="dialog"], [role="alertdialog"]') ? durations.base : 0,
  fill: "backwards",
});

/** A row added: its space opens under the row above and it fades in inside it. */
const open = (row: HTMLElement): void => {
  const height = `${row.offsetHeight}px`;
  row.animate(
    [
      {
        height: "0px",
        minHeight: "0px",
        paddingTop: "0px",
        paddingBottom: "0px",
        opacity: 0,
        overflow: "clip",
      },
      { height, minHeight: "0px", overflow: "clip" },
    ],
    timing(),
  );
};

/** Rows removed: the space they left closes, above the row that followed them or at the end. */
const close = (gap: number, next: HTMLElement | undefined, list: HTMLElement): void => {
  const from = next ? { marginTop: `${gap}px` } : { paddingBottom: `${gap}px` };
  (next ?? list).animate([from, {}], timing());
};

/**
 * Makes room in a list: a new row opens its space and a removed one's space folds away, over `slow`
 * (STYLE-GUIDE 11.1), so the rows below move to their new place rather than jump. The list itself is
 * already right for assistive technology; only the drawing moves.
 *
 * `ids` are the rows in the order the list draws them, one element each; a capped list may draw only
 * the first of them. Nothing moves on first
 * view, when "Show all" reveals rows that were already in `ids`, or with reduced motion.
 */
export function useRowsMakeRoom(
  list: RefObject<HTMLElement | null>,
  ids: ReadonlyArray<string>,
): void {
  const seen = useRef<{ ids: ReadonlyArray<string>; heights: Map<string, number> } | null>(null);
  const drawnRows = useRef(0);
  const order = ids.join("\n");

  // No deps: "Show all" draws more rows with the same `ids`, and their heights are needed if one is
  // deleted. A render that changes neither stops at the first check.
  useIsomorphicLayoutEffect(() => {
    const root = list.current;
    if (
      !root ||
      (seen.current?.ids.join("\n") === order && drawnRows.current === root.children.length)
    ) {
      return;
    }
    drawnRows.current = root.children.length;
    const now = order === "" ? [] : order.split("\n");
    const rows = new Map<string, HTMLElement>();
    for (const [at, row] of [...root.children].entries()) {
      const id = now[at];
      if (id !== undefined && row instanceof HTMLElement) {
        rows.set(id, row);
      }
    }
    const last = seen.current;
    seen.current = {
      ids: now,
      heights: new Map([...rows].map(([id, row]) => [id, row.offsetHeight])),
    };
    if (!last || last.ids.join("\n") === order || typeof root.animate !== "function") {
      return;
    }
    // A different list altogether (a filter, another page's rows) is not rows coming and going.
    if (isReducedMotion() || !last.ids.some((id) => now.includes(id))) {
      return;
    }
    for (const id of now) {
      const row = rows.get(id);
      if (row && !last.ids.includes(id)) {
        open(row);
      }
    }
    let gap = 0;
    for (const id of last.ids) {
      if (now.includes(id)) {
        const next = rows.get(id);
        if (gap > 0 && next) {
          close(gap, next, root);
          gap = 0;
        }
      } else {
        gap += last.heights.get(id) ?? 0;
      }
    }
    if (gap > 0) {
      close(gap, undefined, root);
    }
  });
}

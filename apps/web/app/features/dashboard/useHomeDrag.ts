import { isReducedMotion } from "@repo/ui";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { dropIndexAt } from "./dropIndexAt";

const ITEM = "[data-home-item]";
const HANDLE = "[data-home-handle]";
/** How far the pointer travels before a press becomes a drag, and between two changes of order. */
const START_PX = 6;
const TRAVEL_PX = 20;
/** How near the top or bottom of the window a drag scrolls the page, and how fast at the edge. */
const EDGE_PX = 96;
const EDGE_SPEED = 18;
const SLIDE = { duration: 200, easing: "ease-out" };

interface Drag {
  key: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Where in the item the pointer took hold. */
  gripX: number;
  gripY: number;
  isMoving: boolean;
  order: ReadonlyArray<string>;
  /** Where in the grid the pointer was when the order last changed, so scrolling counts too. */
  turnX: number;
  turnY: number;
}

export interface HomeDragOptions {
  grid: RefObject<HTMLUListElement | null>;
  /** The keys in the order drawn, with what each spans: it changes when anything moves. */
  arrangement: string;
  order: ReadonlyArray<string>;
  /** The item under the pointer and the order it would leave, or null when the drag is over. */
  onDrag: (dragged: { key: string; order: ReadonlyArray<string> } | null) => void;
  onDrop: (key: string, to: number) => void;
}

const itemOf = (grid: HTMLElement, key: string): HTMLElement | null =>
  [...grid.querySelectorAll<HTMLElement>(ITEM)].find((item) => item.dataset["homeItem"] === key) ??
  null;

/** The part of an item that follows the pointer, over the place it would drop into. */
const movingPart = (item: HTMLElement | null) =>
  item?.querySelector<HTMLElement>("[data-home-content]") ?? null;

/** How fast to scroll with the pointer this near the top or bottom of the window. */
const edgeSpeed = (y: number, top: number, bottom: number): number => {
  const into = y < top + EDGE_PX ? y - top - EDGE_PX : Math.max(0, y - bottom + EDGE_PX);
  return Math.max(-1, Math.min(1, into / EDGE_PX)) * EDGE_SPEED;
};

const swallow = (event: Event): void => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * Dragging a card or chart to a new place: a mouse takes hold anywhere on it, a finger only by its
 * handle, so the page still scrolls. The others make room as it passes, and nothing is saved until
 * it is dropped. Escape puts it back.
 */
function useHomeDrag({ grid, arrangement, order, onDrag, onDrop }: HomeDragOptions) {
  const latest = useRef({ order, onDrag, onDrop });
  useLayoutEffect(() => {
    latest.current = { order, onDrag, onDrop };
  });

  // Whatever changed place slides there from where it was.
  const places = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const was = places.current;
    places.current = new Map();
    for (const item of grid.current?.querySelectorAll<HTMLElement>(ITEM) ?? []) {
      const key = item.dataset["homeItem"] ?? "";
      const now = { x: item.offsetLeft, y: item.offsetTop };
      const before = was.get(key);
      places.current.set(key, now);
      if (
        before &&
        (before.x !== now.x || before.y !== now.y) &&
        !item.hasAttribute("data-dragging") &&
        !isReducedMotion()
      ) {
        item.animate?.(
          [{ translate: `${before.x - now.x}px ${before.y - now.y}px` }, { translate: "0 0" }],
          SLIDE,
        );
      }
    }
  }, [grid, arrangement]);

  useEffect(() => {
    const list = grid.current;
    if (!list) {
      return;
    }
    let drag: Drag | null = null;
    let frame = 0;

    const follow = (held: Drag) => {
      const item = itemOf(list, held.key);
      const part = movingPart(item);
      if (item && part) {
        const box = list.getBoundingClientRect();
        const x = held.x - held.gripX - box.left - item.offsetLeft;
        const y = held.y - held.gripY - box.top - item.offsetTop;
        part.style.translate = `${x}px ${y}px`;
      }
    };

    const reorder = (held: Drag) => {
      const box = list.getBoundingClientRect();
      const at = { x: held.x - box.left, y: held.y - box.top };
      if (Math.hypot(at.x - held.turnX, at.y - held.turnY) < TRAVEL_PX) {
        return;
      }
      const items = [...list.querySelectorAll<HTMLElement>(ITEM)].map((item) => ({
        key: item.dataset["homeItem"] ?? "",
        left: item.offsetLeft,
        top: item.offsetTop,
        width: item.offsetWidth,
        height: item.offsetHeight,
      }));
      const to = dropIndexAt(items, at);
      if (to === null || held.order[to] === held.key) {
        return;
      }
      const next = held.order.filter((key) => key !== held.key);
      next.splice(to, 0, held.key);
      held.order = next;
      held.turnX = at.x;
      held.turnY = at.y;
      latest.current.onDrag({ key: held.key, order: next });
    };

    const tick = () => {
      if (!drag?.isMoving) {
        return;
      }
      const header = Number.parseFloat(
        getComputedStyle(list).getPropertyValue("--app-header-offset"),
      );
      const speed = edgeSpeed(drag.y, header || 0, window.innerHeight);
      if (speed !== 0) {
        window.scrollBy(0, speed);
      }
      reorder(drag);
      follow(drag);
      frame = requestAnimationFrame(tick);
    };

    const finish = (isDropped: boolean) => {
      const ended = drag;
      drag = null;
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape, true);
      if (!ended?.isMoving) {
        return;
      }
      const part = movingPart(itemOf(list, ended.key));
      if (part) {
        const { translate } = part.style;
        part.style.translate = "";
        if (!isReducedMotion()) {
          part.animate?.([{ translate }, { translate: "0 0" }], SLIDE);
        }
      }
      // The press that ended the drag is not a click on whatever it ended over.
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true));
      const to = ended.order.indexOf(ended.key);
      if (isDropped && to !== latest.current.order.indexOf(ended.key)) {
        latest.current.onDrop(ended.key, to);
      }
      latest.current.onDrag(null);
    };

    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) {
        return;
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.isMoving && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > START_PX) {
        drag.isMoving = true;
        latest.current.onDrag({ key: drag.key, order: drag.order });
        frame = requestAnimationFrame(tick);
      }
    };
    const drop = (event: PointerEvent) => {
      if (event.pointerId === drag?.pointerId) {
        finish(true);
      }
    };
    const cancel = (event: PointerEvent) => {
      if (event.pointerId === drag?.pointerId) {
        finish(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && drag?.isMoving) {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      }
    };

    const press = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const item = target?.closest<HTMLElement>(ITEM);
      const key = item?.dataset["homeItem"];
      const isHandle = Boolean(target?.closest(HANDLE));
      const isControl = !isHandle && Boolean(target?.closest("button"));
      const canHold = isHandle || (event.pointerType === "mouse" && !isControl);
      if (drag || !item || !key || !canHold || event.button !== 0) {
        return;
      }
      const box = item.getBoundingClientRect();
      const gridBox = list.getBoundingClientRect();
      const at = { x: event.clientX, y: event.clientY };
      drag = {
        key,
        pointerId: event.pointerId,
        startX: at.x,
        startY: at.y,
        ...at,
        gripX: at.x - box.left,
        gripY: at.y - box.top,
        isMoving: false,
        order: latest.current.order,
        turnX: at.x - gridBox.left,
        turnY: at.y - gridBox.top,
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", drop);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("keydown", escape, true);
    };

    list.addEventListener("pointerdown", press);
    return () => {
      list.removeEventListener("pointerdown", press);
      finish(false);
    };
  }, [grid]);
}

/** Lets Home be dragged while it is on the page. Draws nothing. */
export function HomeDrag(options: HomeDragOptions): null {
  useHomeDrag(options);
  return null;
}

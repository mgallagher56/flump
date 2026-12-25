import { durations, easings } from "@flump/tokens/native";
import { useContext, useEffect, useLayoutEffect, useState } from "react";
import { Animated, Easing, PanResponder } from "react-native";
import type { GestureResponderHandlers } from "react-native";
import { useMayMove } from "../../theme/entrance";
import { SheetScrollContext } from "../BottomSheet/sheetScroll";
import type { SheetScroll } from "../BottomSheet/sheetScroll";
import { dragPlace } from "./dragPlace";
import type { ListedRow } from "./dragPlace";

/** How near the top or bottom of the sheet a drag scrolls it, and how fast at the very edge. */
const EDGE = 72;
const EDGE_SPEED = 12;
const FRAME_MS = 16;

interface ListNow {
  keys: ReadonlyArray<string>;
  gap: number;
  mayMove: boolean;
  scroll: SheetScroll | null;
  onLift: (key: string | null) => void;
  onDrop: (key: string, to: number) => void;
}

/** How fast to scroll with the finger this near the top or bottom of the sheet. */
export function edgeSpeed(y: number, { top, bottom }: { top: number; bottom: number }): number {
  const into = y < top + EDGE ? y - top - EDGE : Math.max(0, y - bottom + EDGE);
  return Math.max(-1, Math.min(1, into / EDGE)) * EDGE_SPEED;
}

/** The list's drags, made once for its life and told what is true now by `update`. */
function createDrags(first: ListNow) {
  let list = first;
  const boxes = new Map<string, { y: number; height: number }>();
  const offsets = new Map<string, Animated.Value>();
  const handlers = new Map<string, GestureResponderHandlers>();
  let end: (() => void) | null = null;
  let dropped = false;

  const offsetOf = (key: string): Animated.Value => {
    const known = offsets.get(key) ?? new Animated.Value(0);
    offsets.set(key, known);
    return known;
  };
  const slide = (key: string, toValue: number) => {
    if (!list.mayMove) {
      offsetOf(key).setValue(toValue);
      return;
    }
    // On the JS driver, as the finger sets the held row's value.
    Animated.timing(offsetOf(key), {
      toValue,
      duration: durations.fast,
      easing: Easing.bezier(...easings.enter),
      useNativeDriver: false,
      isInteraction: false,
    }).start();
  };

  const responderFor = (key: string): GestureResponderHandlers => {
    let rows: Array<ListedRow> = [];
    let from = 0;
    let to = 0;
    let finger = { dy: 0, y: 0 };
    let startedAt = 0;
    let edges: { top: number; bottom: number } | null = null;
    /** False once the drag is over, though the finger may still be down (the list changed). */
    let held = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const carry = () => {
      const dy = finger.dy + (list.scroll?.at() ?? 0) - startedAt;
      offsetOf(key).setValue(dy);
      const next = dragPlace(rows, key, dy);
      if (next === to) {
        return;
      }
      to = next;
      const room = (rows[from]?.height ?? 0) + list.gap;
      rows.forEach((row, i) => {
        if (i !== from) {
          slide(row.key, i > from && i <= to ? -room : i < from && i >= to ? room : 0);
        }
      });
    };
    const letGo = () => {
      clearInterval(timer);
      held = false;
      end = null;
      list.scroll?.hold(false);
      list.onLift(null);
    };
    const putBack = () => {
      letGo();
      for (const row of rows) {
        slide(row.key, 0);
      }
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => end === null,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        rows = list.keys.flatMap((each) => {
          const box = boxes.get(each);
          return box ? [{ key: each, ...box }] : [];
        });
        from = rows.findIndex((row) => row.key === key);
        to = from;
        finger = { dy: 0, y: 0 };
        startedAt = list.scroll?.at() ?? 0;
        edges = null;
        list.scroll?.edges((found) => {
          edges = found;
        });
        end = putBack;
        held = true;
        list.scroll?.hold(true);
        list.onLift(key);
        timer = setInterval(() => {
          const speed = edges && finger.dy !== 0 ? edgeSpeed(finger.y, edges) : 0;
          if (speed !== 0) {
            list.scroll?.by(speed);
            carry();
          }
        }, FRAME_MS);
      },
      onPanResponderMove: (_event, { dy, moveY }) => {
        if (held) {
          finger = { dy, y: moveY };
          carry();
        }
      },
      onPanResponderRelease: () => {
        if (!held) {
          return;
        }
        if (to === from || from < 0) {
          putBack();
          return;
        }
        letGo();
        // Every row settles in its place at the next `update`, in the new order or, if nothing
        // came of the drop, in the old one.
        dropped = true;
        list.onDrop(key, to);
      },
      onPanResponderTerminate: () => {
        if (held) {
          putBack();
        }
      },
    }).panHandlers;
  };

  return {
    offsetOf,
    handlersFor: (key: string): GestureResponderHandlers => {
      const known = handlers.get(key) ?? responderFor(key);
      handlers.set(key, known);
      return known;
    },
    place: (key: string, box: { y: number; height: number }) => boxes.set(key, box),
    update: (next: ListNow) => {
      const moved = next.keys.join() !== list.keys.join();
      list = next;
      if (moved || dropped) {
        dropped = false;
        end?.();
        offsets.forEach((offset) => {
          offset.stopAnimation();
          offset.setValue(0);
        });
      }
    },
    stop: () => end?.(),
  };
}

/**
 * Rows carried by a handle to a new place: the others make room as one passes, the sheet scrolls
 * at its edges, and nothing changes until it is let go.
 */
export function useRowDrag({ keys, gap, onDrop }: Pick<ListNow, "keys" | "gap" | "onDrop">) {
  const mayMove = useMayMove();
  const scroll = useContext(SheetScrollContext);
  const [lifted, onLift] = useState<string | null>(null);
  const now: ListNow = { keys, gap, mayMove, scroll, onLift, onDrop };
  const [drags] = useState(() => createDrags(now));
  useLayoutEffect(() => drags.update(now));
  useEffect(() => () => drags.stop(), [drags]);
  return { lifted, drags };
}

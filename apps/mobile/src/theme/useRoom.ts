import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { LayoutChangeEvent, ViewInstance } from "react-native";

export interface Room {
  readonly width: number;
  readonly height: number;
}

/** Under this a new measurement is rounding, not a change. */
const SAME = 0.5;

/**
 * The room a view has, for a drawing sized from it. It is read in the same commit that lays the view
 * out, before anything is drawn: `onLayout` arrives a frame late, which showed the drawing at its
 * old size, or not at all, for that frame. `onLayout` still tells a change from elsewhere (a turned
 * phone). While `held`, the last room is kept.
 */
export function useRoom(held = false): {
  ref: RefObject<ViewInstance | null>;
  room: Room | null;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const ref = useRef<ViewInstance>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const take = useCallback(
    ({ width, height }: Room) => {
      if (held || width <= 0 || height <= 0) {
        return;
      }
      setRoom((was) =>
        was && Math.abs(was.width - width) < SAME && Math.abs(was.height - height) < SAME
          ? was
          : { width, height },
      );
    },
    [held],
  );
  useLayoutEffect(() => {
    ref.current?.measure((_x, _y, width, height) => take({ width, height }));
  });
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => take(event.nativeEvent.layout),
    [take],
  );
  return { ref, room, onLayout };
}

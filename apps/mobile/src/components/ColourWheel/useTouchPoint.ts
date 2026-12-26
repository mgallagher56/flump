import { useContext, useEffect, useRef } from "react";
import type { GestureResponderEvent } from "react-native";
import { HoldScrollContext } from "../../theme/holdScroll";

interface Point {
  x: number;
  y: number;
}

/** Points a finger moves sideways before a slider takes it from the page. */
const CLAIM = 6;

interface TouchPointOptions {
  /** Takes a tap or a sideways drag only, so a scroll can start here. */
  sideways?: boolean;
}

/**
 * Follows a finger on a control, in points from the control's top left, and holds the page still
 * under it. Moves are counted from the page, because a view's own position for a moving finger
 * changes once the finger leaves it. Its children must not take touches.
 */
export function useTouchPoint(
  onPoint: (point: Point) => void,
  { sideways = false }: TouchPointOptions = {},
) {
  const holdScroll = useContext(HoldScrollContext);
  const start = useRef({ x: 0, y: 0, pageX: 0, pageY: 0 });
  const held = useRef(false);
  const hold = (next: boolean) => {
    if (held.current !== next) {
      held.current = next;
      holdScroll(next);
    }
  };
  // A control that goes away under the finger never hears it lift.
  useEffect(
    () => () => {
      if (held.current) {
        holdScroll(false);
      }
    },
    [holdScroll],
  );
  const movedBy = ({ nativeEvent }: GestureResponderEvent): Point => ({
    x: nativeEvent.pageX - start.current.pageX,
    y: nativeEvent.pageY - start.current.pageY,
  });
  const tell = (by: Point) => onPoint({ x: start.current.x + by.x, y: start.current.y + by.y });
  return {
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => !held.current,
    onResponderGrant: ({ nativeEvent }: GestureResponderEvent) => {
      const { locationX: x, locationY: y, pageX, pageY } = nativeEvent;
      start.current = { x, y, pageX, pageY };
      if (!sideways) {
        hold(true);
        onPoint({ x, y });
      }
      // On Android this also keeps the scroll view from taking the finger.
      return !sideways;
    },
    onResponderMove: (event: GestureResponderEvent) => {
      const by = movedBy(event);
      if (!held.current && Math.abs(by.x) > CLAIM && Math.abs(by.x) > Math.abs(by.y)) {
        hold(true);
      }
      if (held.current) {
        tell(by);
      }
    },
    onResponderRelease: (event: GestureResponderEvent) => {
      const by = movedBy(event);
      if (!held.current && Math.hypot(by.x, by.y) <= CLAIM) {
        tell(by);
      }
      hold(false);
    },
    onResponderTerminate: () => hold(false),
  };
}

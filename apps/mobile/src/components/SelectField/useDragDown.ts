import { durations, easings } from "@flump/tokens/native";
import { useEffect, useLayoutEffect, useState } from "react";
import { Animated, Easing, PanResponder } from "react-native";
import { useMayMove } from "../../theme/entrance";

/** Points a finger moves down before the sheet takes the touch, so a tap on Cancel is not taken. */
const CLAIM = 8;
/** Let go this far down, or with a flick this fast (points a millisecond), the sheet closes. */
const CLOSE_AT = 96;
const FLICK = 0.6;

interface Sheet {
  mayMove: boolean;
  onClose: () => void;
}

/** The gesture, made once for a sheet's life and told what is true now by `update`. */
function createDrag(offset: Animated.Value, first: Sheet) {
  let sheet = first;
  const settleBack = () => {
    if (!sheet.mayMove) {
      offset.setValue(0);
      return;
    }
    Animated.timing(offset, {
      toValue: 0,
      duration: durations.base,
      easing: Easing.bezier(...easings.enter),
      useNativeDriver: false,
      isInteraction: false,
    }).start();
  };
  const { panHandlers } = PanResponder.create({
    onMoveShouldSetPanResponder: (_event, { dx, dy }) => dy > CLAIM && dy > Math.abs(dx),
    onPanResponderMove: (_event, { dy }) => offset.setValue(Math.max(0, dy)),
    onPanResponderRelease: (_event, { dy, vy }) => {
      if (dy > CLOSE_AT || (dy > 0 && vy > FLICK)) {
        sheet.onClose();
      } else {
        settleBack();
      }
    },
    onPanResponderTerminate: settleBack,
  });
  return {
    handlers: panHandlers,
    update: (next: Sheet) => {
      sheet = next;
    },
  };
}

/**
 * Android's sheet from the bottom follows a finger that pulls its top down, and closes when let go
 * (STYLE-GUIDE 11.1, "A sheet is dragged down"); a short pull settles it back. iOS page sheets do
 * this themselves. `open` puts the sheet back in place for the next time.
 */
export function useDragDown(open: boolean, onClose: () => void) {
  const mayMove = useMayMove();
  const [offset] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => createDrag(offset, { mayMove, onClose }));
  useLayoutEffect(() => drag.update({ mayMove, onClose }));

  useEffect(() => {
    if (open) {
      offset.setValue(0);
    }
  }, [open, offset]);
  useEffect(() => () => offset.stopAnimation(), [offset]);

  return { offset, handlers: drag.handlers };
}

import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useReduceMotion({ reduceUntilKnown = false, enabled = true } = {}): boolean {
  const [reduce, setReduce] = useState(reduceUntilKnown);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (live) {
          setReduce(on);
        }
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      subscription.remove();
    };
  }, [enabled]);
  return reduce;
}

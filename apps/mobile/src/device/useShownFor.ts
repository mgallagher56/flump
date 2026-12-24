import { useEffect, useEffectEvent, useState } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * Whether something that goes away by itself is still on show: true for `ms` from each new `key`,
 * or for longer where Android's "Time to take action" setting asks for it. Null `ms` never ends.
 * `onOver` is told when the time is up.
 */
export function useShownFor(key: string | null, ms: number | null, onOver?: () => void): boolean {
  const [timed, setTimed] = useState({ key, over: false });
  if (timed.key !== key) {
    setTimed({ key, over: false });
  }
  const finish = useEffectEvent(() => {
    setTimed({ key, over: true });
    onOver?.();
  });
  useEffect(() => {
    if (key === null || ms === null) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    const start = (wait: number) => {
      if (live) {
        timer = setTimeout(finish, Math.max(ms, wait));
      }
    };
    AccessibilityInfo.getRecommendedTimeoutMillis(ms).then(start, () => start(ms));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, ms]);
  return timed.key !== key || !timed.over;
}

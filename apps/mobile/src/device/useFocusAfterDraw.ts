import { useCallback, useEffect, useRef, useState } from "react";
import type { HostInstance } from "react-native";
import { focusScreenReader } from "./focusScreenReader";

export const SCREEN_READER_SETTLE_MS = 500;

export function useFocusAfterDraw<T extends HostInstance>() {
  const target = useRef<T>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (asked === 0) {
      return;
    }
    const timer = setTimeout(() => focusScreenReader(target.current), SCREEN_READER_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [asked]);
  const focusTarget = useCallback(() => setAsked((times) => times + 1), []);
  const stayPut = useCallback(() => setAsked(0), []);
  return { target, focusTarget, stayPut };
}

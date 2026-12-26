import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { HostInstance } from "react-native";
import { focusScreenReader } from "../device/focusScreenReader";
import { useScreenReaderOn } from "../device/useScreenReaderOn";
import { useShowInPage } from "./showInPage";

export const SCREEN_READER_SETTLE_MS = 500;

export function useFocusAfterDraw<T extends HostInstance>({
  alreadyShown = false,
  move = focusScreenReader,
} = {}) {
  const target = useRef<T>(null);
  const [asked, setAsked] = useState(0);
  const readerOn = useScreenReaderOn();
  const showInPage = useShowInPage();
  const show = useEffectEvent(() => {
    if (readerOn && !alreadyShown && target.current) {
      showInPage(target.current);
    }
  });
  useEffect(() => {
    if (asked === 0) {
      return;
    }
    show();
    const timer = setTimeout(() => move(target.current), SCREEN_READER_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [asked, move]);
  const focusTarget = useCallback(() => setAsked((times) => times + 1), []);
  const stayPut = useCallback(() => setAsked(0), []);
  return { target, focusTarget, stayPut };
}

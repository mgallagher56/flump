import { useEffect } from "react";
import type { RefObject } from "react";
import type { HostInstance } from "react-native";
import { focusScreenReader } from "./focusScreenReader";

export function useScreenReaderFocus(
  target: RefObject<HostInstance | null>,
  signal: unknown,
): void {
  useEffect(() => {
    if (signal) {
      focusScreenReader(target.current);
    }
  }, [target, signal]);
}

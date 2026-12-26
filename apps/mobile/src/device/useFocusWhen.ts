import { useEffect } from "react";
import type { RefObject } from "react";

export function useFocusWhen(
  target: RefObject<{ focus: () => void } | null>,
  signal: boolean,
): void {
  useEffect(() => {
    if (signal) {
      target.current?.focus();
    }
  }, [target, signal]);
}

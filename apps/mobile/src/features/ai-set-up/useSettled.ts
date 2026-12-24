import { useCallback, useRef } from "react";

const STEP_SETTLE_MS = 350;

export function useSettled(): () => boolean {
  const pressedAt = useRef(0);
  return useCallback(() => {
    if (Date.now() - pressedAt.current <= STEP_SETTLE_MS) {
      return false;
    }
    pressedAt.current = Date.now();
    return true;
  }, []);
}

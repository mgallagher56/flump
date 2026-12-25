import { useEffect, useRef } from "react";

export const ARRIVAL_CHECK_MS = 5000;

const isInFront = () =>
  navigator.onLine && document.visibilityState === "visible" && document.hasFocus();

export function useArrivalCheck(isWaiting: boolean, check: () => void): void {
  const latest = useRef(check);
  useEffect(() => {
    latest.current = check;
  }, [check]);

  useEffect(() => {
    if (!isWaiting) {
      return;
    }
    const checkInFront = () => {
      if (isInFront()) {
        latest.current();
      }
    };
    const interval = setInterval(checkInFront, ARRIVAL_CHECK_MS);
    window.addEventListener("focus", checkInFront);
    document.addEventListener("visibilitychange", checkInFront);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", checkInFront);
      document.removeEventListener("visibilitychange", checkInFront);
    };
  }, [isWaiting]);
}

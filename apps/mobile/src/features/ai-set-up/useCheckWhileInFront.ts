import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useScreenFocused } from "../../navigation/screenFocus";

export const CHECK_EVERY_MS = 5000;

const isAway = (state: string | null | undefined) => state === "background" || state === "inactive";

export function useCheckWhileInFront(check: () => Promise<void>, enabled: boolean): void {
  const focused = useScreenFocused();
  const [away, setAway] = useState(() => isAway(AppState.currentState));
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setAway(isAway(state)));
    return () => subscription.remove();
  }, []);
  const latest = useRef(check);
  useEffect(() => {
    latest.current = check;
  }, [check]);
  const runs = enabled && focused && !away;
  useEffect(() => {
    if (!runs) {
      return;
    }
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      await latest.current().catch(() => undefined);
      if (live) {
        timer = setTimeout(() => void run(), CHECK_EVERY_MS);
      }
    };
    void run();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [runs]);
}

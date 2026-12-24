import { useEffect, useEffectEvent } from "react";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";

export function useAppStateChange(onChange: (state: AppStateStatus) => void, enabled = true): void {
  const changed = useEffectEvent(onChange);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const subscription = AppState.addEventListener("change", (state) => changed(state));
    return () => subscription.remove();
  }, [enabled]);
}

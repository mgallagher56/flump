import { useEffect, useEffectEvent } from "react";
import { BackHandler } from "react-native";

/** Android's Back calls `onBack` in place of leaving the page; null leaves Back alone. */
export function useHardwareBack(onBack: (() => void) | null): void {
  const back = useEffectEvent(() => onBack?.());
  const listening = onBack !== null;
  useEffect(() => {
    if (!listening) {
      return;
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, [listening]);
}

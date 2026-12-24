import { useEffect } from "react";
import { BackHandler } from "react-native";

/** Android's Back calls `onBack` in place of leaving the page; null leaves Back alone. */
export function useHardwareBack(onBack: (() => void) | null): void {
  useEffect(() => {
    if (!onBack) {
      return;
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
}

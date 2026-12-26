import { AccessibilityInfo, Platform } from "react-native";
import { problemHaptic } from "./haptics";

export function sayProblem(message: string) {
  if (Platform.OS === "ios") {
    AccessibilityInfo.announceForAccessibility(message);
  }
  problemHaptic();
}

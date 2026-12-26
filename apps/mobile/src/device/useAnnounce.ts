import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";

export function useAnnounce(
  text: string | null | undefined,
  { afterMs = 0, about = "" }: { afterMs?: number; about?: string } = {},
): void {
  useEffect(() => {
    if (!text) {
      return;
    }
    if (afterMs === 0) {
      AccessibilityInfo.announceForAccessibility(text);
      return;
    }
    const timer = setTimeout(() => AccessibilityInfo.announceForAccessibility(text), afterMs);
    return () => clearTimeout(timer);
  }, [text, afterMs, about]);
}

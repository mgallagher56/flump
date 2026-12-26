import { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/**
 * Reads `text` out when it appears or changes, on iOS only. `accessibilityLiveRegion` reaches
 * Android alone, so the line that carries it keeps that, and iOS is told here; neither platform
 * hears it twice. Null says nothing.
 */
export function useAnnounceOnIos(text: string | null, repeatIfCutOff = false) {
  useEffect(() => {
    if (!text || Platform.OS !== "ios") {
      return;
    }
    const cutOff = repeatIfCutOff
      ? AccessibilityInfo.addEventListener("announcementFinished", ({ announcement, success }) => {
          if (announcement === text) {
            cutOff?.remove();
            if (!success) {
              AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
            }
          }
        })
      : null;
    AccessibilityInfo.announceForAccessibility(text);
    return () => cutOff?.remove();
  }, [text, repeatIfCutOff]);
}

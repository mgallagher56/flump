import { AccessibilityInfo, findNodeHandle } from "react-native";
import type { TextRef } from "../components/Text/Text";

/** Moves a screen reader's focus to `view`, or sends the focus event where there is no handle. */
export function focusScreenReader(view: TextRef | null | undefined) {
  if (!view) {
    return;
  }
  const node = findNodeHandle(view);
  if (node != null) {
    AccessibilityInfo.setAccessibilityFocus(node);
  } else {
    AccessibilityInfo.sendAccessibilityEvent(view, "focus");
  }
}

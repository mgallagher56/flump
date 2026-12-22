import { requireOptionalNativeModule } from "expo";
import { AccessibilityInfo, findNodeHandle, Platform } from "react-native";
import type { HostInstance } from "react-native";

/** The app's own FlumpDevice module (apps/mobile/modules/flump-device), Android's half. */
interface FlumpDeviceModule {
  /** Missing from a build older than 22 December 2026. */
  focusScreenReader?: (viewTag: number) => Promise<void>;
}

/**
 * Moves a screen reader's focus to `view`: the one way the app does it.
 *
 * On Android, React Native's own "focus" is only an event saying the view took input focus. TalkBack
 * reads the view out but stays where it was, and is lost if that control has gone (a Reset button
 * that leaves once pressed). So the app's native module asks for accessibility focus itself. A build
 * without it, or a view with no node handle, still gets React Native's event.
 */
export function focusScreenReader(view: HostInstance | null | undefined) {
  if (!view) {
    return;
  }
  const node = findNodeHandle(view);
  if (node == null) {
    AccessibilityInfo.sendAccessibilityEvent(view, "focus");
    return;
  }
  const native =
    Platform.OS === "android"
      ? requireOptionalNativeModule<FlumpDeviceModule>("FlumpDevice")
      : null;
  if (native?.focusScreenReader) {
    native.focusScreenReader(node).catch(() => AccessibilityInfo.setAccessibilityFocus(node));
  } else {
    AccessibilityInfo.setAccessibilityFocus(node);
  }
}

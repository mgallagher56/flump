import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { Platform, View } from "react-native";
import type { ViewProps } from "react-native";

/** The app's own FlumpDevice module (apps/mobile/modules/flump-device), Android's half. */
interface FlumpDeviceModule {
  /** Missing from a build older than 25 December 2026. */
  hasDragTouch?: boolean;
}

/**
 * Round the handle of a row that is dragged inside a list, so that the list never takes the touch
 * first. Only Android needs it (DragTouchView.kt says why): elsewhere, and on a build without it,
 * this is a plain view.
 */
export const DragTouch: ComponentType<ViewProps> =
  Platform.OS === "android" &&
  requireOptionalNativeModule<FlumpDeviceModule>("FlumpDevice")?.hasDragTouch
    ? requireNativeView<ViewProps>("FlumpDevice")
    : View;

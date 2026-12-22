import type { DeviceNoun } from "@flump/copy/device";
import { Dimensions, Platform } from "react-native";
import { MOBILE_WIDTH_STEPS } from "../theme/pageColumn";

/** What the device is, as the copy names it. */
export interface DeviceFacts {
  readonly os: string;
  /** iOS only: `Platform.isPad`. */
  readonly isPad: boolean;
  /** The whole screen, not the window, so a Split View or split-screen window never changes it. */
  readonly screen: { readonly width: number; readonly height: number };
}

/**
 * "iPad" on an iPad, "device" on an Android device whose smallest screen side is at least 600 dp
 * (sw600dp, `MOBILE_WIDTH_STEPS.tablet`, the rule `TabletOrientation.kt` turns the device by),
 * otherwise "phone" (an iPhone, an Android phone, and anything else). A large Android screen may
 * be a foldable unfolded, a Chromebook or a desktop window, not a tablet, and the noun is fixed at
 * startup, so it says "device". An iPad app running on a Mac also says "iPad": accepted.
 */
export function deviceNounFor({ os, isPad, screen }: DeviceFacts): DeviceNoun {
  if (os === "ios") {
    return isPad ? "iPad" : "phone";
  }
  if (os === "android") {
    return Math.min(screen.width, screen.height) >= MOBILE_WIDTH_STEPS.tablet ? "device" : "phone";
  }
  return "phone";
}

/** This device's noun, from the platform and the screen's size. */
export function workOutDeviceNoun(): DeviceNoun {
  return deviceNounFor({
    os: Platform.OS,
    isPad: Platform.OS === "ios" && Platform.isPad,
    screen: Dimensions.get("screen"),
  });
}

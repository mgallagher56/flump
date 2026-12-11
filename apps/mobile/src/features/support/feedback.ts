import { FEEDBACK_SOURCE_MAX } from "@flump/api-contract";
import type { FeedbackPlatform } from "@flump/api-contract";
import { Platform } from "react-native";

/** Sent when the screen cannot be named. */
export const FALLBACK_FEEDBACK_SOURCE = "mobile";

/**
 * The screen a note was sent from, as the short source key the API takes (`mobile.more`), web's
 * `feedbackSource` on a phone. Only letters, digits, dots, underscores and hyphens are kept, so an
 * odd route parameter can never carry anything else, and the key fits the contract's limit.
 */
export function feedbackSource(screen: string | null | undefined): string {
  const name = (screen ?? "").replaceAll(/[^A-Za-z0-9._-]/g, "");
  const key = `mobile.${name}`.slice(0, FEEDBACK_SOURCE_MAX).replace(/[._-]+$/, "");
  return key === "" ? FALLBACK_FEEDBACK_SOURCE : key;
}

/** The platform the API records: `ios` or `android` (anything else is sent as `android`). */
export function feedbackPlatform(os: string = Platform.OS): FeedbackPlatform {
  return os === "ios" ? "ios" : "android";
}

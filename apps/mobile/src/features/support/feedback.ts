import { BUSINESS_DETAILS } from "@flump/business-details";
import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * This build's version, as the version gate sends it (`createAppSession`). "0.0.0" until the app
 * config carries a real one.
 */
export function appVersion(): string {
  return Constants.expoConfig?.version ?? "0.0.0";
}

/**
 * The same mailto as web's "Send feedback" (`apps/web/app/utils/support.ts`): the support address
 * from the business details, and a subject with only where it came from and the version. Never an
 * amount or anything typed, and no body. The address is a placeholder until the owner sets it, as
 * on web; it changes here when it changes there.
 */
export function feedbackMailto(version: string, platform: string = Platform.OS): string {
  const subject = `Flump feedback [app-${platform}] [${version}]`;
  return `mailto:${BUSINESS_DETAILS.supportEmail.value}?subject=${encodeURIComponent(subject)}`;
}

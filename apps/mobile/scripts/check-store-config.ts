import { readAuthConfig, readConfig, readRevenueCatKey, readSiteConfig } from "../src/config";

if (process.env.EAS_BUILD_PROFILE === "production") {
  const release = { releaseBuild: true };
  const {
    EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_WORKOS_CLIENT_ID,
    EXPO_PUBLIC_WORKOS_API_URL,
    EXPO_PUBLIC_MARKETING_URL,
    EXPO_PUBLIC_WEB_APP_URL,
    EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  } = process.env;
  readConfig({ EXPO_PUBLIC_API_URL }, release);
  readAuthConfig({ EXPO_PUBLIC_WORKOS_CLIENT_ID, EXPO_PUBLIC_WORKOS_API_URL }, release);
  readSiteConfig({ EXPO_PUBLIC_MARKETING_URL, EXPO_PUBLIC_WEB_APP_URL }, release);
  readRevenueCatKey("ios", { EXPO_PUBLIC_REVENUECAT_IOS_KEY });
  readRevenueCatKey("android", { EXPO_PUBLIC_REVENUECAT_ANDROID_KEY });
}

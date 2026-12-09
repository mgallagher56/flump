import type { ExpoConfig } from "expo/config";
import { AndroidConfig, withAndroidManifest } from "expo/config-plugins";
import type { ExportedConfig } from "expo/config-plugins";

/** The iOS Face ID sentence (E12 S9): neutral en-GB, the same words as `src/copy/accountData.ts`. */
export const FACE_ID_PERMISSION = "Flump uses Face ID to open the app when you turn on app lock.";

/**
 * The app icon's background: the Midnight canvas (dark `surface.canvas`; appConfig.test.ts checks
 * it). A literal, because Expo reads this file before the workspace packages are built.
 */
export const ICON_BACKGROUND = "#14171c";

/** The splash screen's backgrounds: each theme's `surface.canvas` (appConfig.test.ts checks). */
export const SPLASH_BACKGROUND = { light: "#eef6f3", dark: ICON_BACKGROUND } as const;

/** The SplashScreen API's icon square on Android 12 and later (an icon with no background). */
export const ANDROID_SPLASH_ICON_DP = 288;

/**
 * The splash screen (basics sweep, owner go 9 Dec 2026): the logo with the name "Flump" under it,
 * on the canvas of the phone's light or dark setting, while the app loads; `app/_layout.tsx` holds
 * it until the first screen has laid out. Drawn by `bun run generate:app-icons` in apps/e2e.
 */
export const SPLASH = {
  image: "./assets/splash-icon.png",
  backgroundColor: SPLASH_BACKGROUND.light,
  // iPhone: the drawing and name about 107 points wide, the size the device check approved.
  imageWidth: 250,
  dark: { image: "./assets/splash-icon-dark.png", backgroundColor: SPLASH_BACKGROUND.dark },
  // Android 12 and later: the image fills the whole 288 dp icon square, and the generator fits the
  // drawing and name to the 192 dp circle Android shows, the largest the SplashScreen API allows.
  android: { imageWidth: ANDROID_SPLASH_ICON_DP },
} as const;

/**
 * Flump mobile app config (E12 S1a). No signing, store or EAS project values yet: those are owner
 * steps OS2, OS3 and OS6 in docs/audit/plans/E12-mobile-rebuild-plan.md section 11. The bundle
 * identifiers below are placeholders until the owner picks the app identifier (OS2).
 */
const baseConfig: ExpoConfig = {
  name: "Flump",
  slug: "flump",
  scheme: "flump",
  version: "0.0.0",
  orientation: "portrait",
  // Follow the system light or dark setting; the theme provider reads the same setting.
  userInterfaceStyle: "automatic",
  // The logo "K2" on the Midnight canvas. Drawn by `bun run generate:app-icons` in apps/e2e. The
  // splash screen is `SPLASH` above (expo-splash-screen; a new dev client build picks it up).
  icon: "./assets/icon.png",
  ios: {
    supportsTablet: false,
    bundleIdentifier: "app.flump.mobile",
  },
  android: {
    package: "app.flump.mobile",
    // The logo inside Android's safe zone, on the Midnight canvas, for every launcher mask.
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: ICON_BACKGROUND,
    },
  },
  // Over-the-air updates come with a later slice (plan section 4.9); off until then.
  updates: { enabled: false },
  // expo-secure-store's plugin points Android Auto Backup and device transfer at rules that leave
  // out the secure store (the refresh token). scripts/check-android-backup.ts checks the prebuild
  // output in CI. Both it and expo-local-authentication (app lock, E12 S9) write iOS's Face ID
  // sentence, so both are given the same neutral one; the last plugin to run wins.
  // expo-router: no `_sitemap` route, which in a development build lists every route; unknown
  // links land on app/(app)/+not-found.tsx inside the session gate (E12 S4).
  plugins: [
    ["expo-router", { sitemap: false }],
    ["expo-secure-store", { configureAndroidBackup: true, faceIDPermission: FACE_ID_PERMISSION }],
    ["expo-local-authentication", { faceIDPermission: FACE_ID_PERMISSION }],
    ["expo-splash-screen", SPLASH],
    ["expo-notifications", { enableRemoteNotifications: false }],
  ],
  experiments: {
    typedRoutes: true,
  },
};

/**
 * Keep Android from restarting MainActivity on system text size (fontScale) and display size
 * (density) changes (E12 S18), so the current route is preserved instead of resetting to Home.
 */
const config: ExportedConfig = withAndroidManifest(baseConfig, (modConfig) => {
  const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(modConfig.modResults);
  const current = mainActivity.$["android:configChanges"] ?? "";
  const values = current
    .split("|")
    .map((value) => value.trim())
    .filter(Boolean);
  for (const flag of ["fontScale", "density"]) {
    if (!values.includes(flag)) {
      values.push(flag);
    }
  }
  mainActivity.$["android:configChanges"] = values.join("|");
  return modConfig;
});

export default config;

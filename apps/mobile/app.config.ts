import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExpoConfig } from "expo/config";
import { AndroidConfig, withAndroidManifest, withDangerousMod } from "expo/config-plugins";
import type { ExportedConfig } from "expo/config-plugins";

/** The iOS Face ID sentence (E12 S9): neutral en-GB, the same words as `packages/copy/src/accountData.ts`. */
export const FACE_ID_PERMISSION = "Flump uses Face ID to open the app when you turn on app lock.";

/** The iOS camera sentence: a tax record's receipt (Self Assessment), neutral en-GB. */
export const CAMERA_PERMISSION = "Flump uses the camera to photograph a receipt for a tax record.";

/** The iOS photo library sentence: a tax record's receipt (Self Assessment), neutral en-GB. */
export const PHOTOS_PERMISSION = "Flump opens your photos to attach a receipt to a tax record.";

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
 * The headings' font, linked into each app at build time so no title changes font as the app opens.
 * Android takes the family name from here, iOS from the font file: both are `HEADING_FONT`
 * (src/theme/textStyle.ts; appConfig.test.ts checks).
 */
const HEADING_FONT_FILES = [
  { path: "./assets/fonts/FlumpHeading-SemiBold.ttf", weight: 600 },
  { path: "./assets/fonts/FlumpHeading-Bold.ttf", weight: 700 },
];
export const FONTS = {
  android: { fonts: [{ fontFamily: "Flump Heading", fontDefinitions: HEADING_FONT_FILES }] },
  ios: { fonts: HEADING_FONT_FILES.map(({ path }) => path) },
};

/**
 * The Android shared preferences that never leave the phone: expo-secure-store's (the refresh token
 * and the keys), and expo-widgets', which holds what a home screen widget shows, unsealed.
 */
export const BACKUP_EXCLUDED_PREFERENCES = ["SecureStore", "expo.modules.widgets"] as const;

const backupRules = [
  `<include domain="sharedpref" path="."/>`,
  // The file's own name on the phone: Android stores preferences called "SecureStore" in "SecureStore.xml".
  ...BACKUP_EXCLUDED_PREFERENCES.map((name) => `<exclude domain="sharedpref" path="${name}.xml"/>`),
].join("\n    ");

/**
 * Android's backup rules, by file name. expo-secure-store's plugin points the manifest at these two
 * names and ships its own copies, which leave out the secure store alone; a file of the same name in
 * the app's resources replaces the library's when Gradle merges them.
 * scripts/check-android-backup.ts reads them the same way.
 */
export const BACKUP_RULE_FILES: Readonly<Record<string, string>> = {
  "secure_store_backup_rules.xml": `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    ${backupRules}
</full-backup-content>
`,
  "secure_store_data_extraction_rules.xml": `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    ${backupRules}
  </cloud-backup>
  <device-transfer>
    ${backupRules}
  </device-transfer>
</data-extraction-rules>
`,
};

/**
 * Flump mobile app config (E12 S1a). No signing or store values yet: those are owner steps OS2 and
 * OS3 in docs/audit/plans/E12-mobile-rebuild-plan.md section 11. The EAS project is linked below
 * (`eas init` cannot write to a dynamic config, so the ID is set here by hand). The bundle
 * identifiers below are placeholders until the owner picks the app identifier (OS2).
 */
const baseConfig: ExpoConfig = {
  name: "Flump",
  slug: "flump",
  scheme: "flump",
  version: "0.0.0",
  // Phones stay in portrait. Tablets turn to any way up (tablet plan, owner pick 11 Dec 2026): on
  // iPad, Expo writes all four orientations under `UISupportedInterfaceOrientations~ipad` whenever
  // `supportsTablet` is on (App Store multitasking needs them, and from the iOS 27 SDK an iPad window
  // can be resized whatever the app asks). On Android the manifest's portrait lock is lifted at
  // start on a tablet (smallest width 600 dp or more) by the FlumpDevice module's package, as
  // Android 16 already does for apps that target API 36.
  orientation: "portrait",
  // Follow the system light or dark setting; the theme provider reads the same setting.
  userInterfaceStyle: "automatic",
  // The logo "K2" on the Midnight canvas. Drawn by `bun run generate:app-icons` in apps/e2e. The
  // splash screen is `SPLASH` above (expo-splash-screen; a new dev client build picks it up).
  icon: "./assets/icon.png",
  ios: {
    // One universal app (tablet plan, owner pick 11 Dec 2026): pages keep one centred column on an
    // iPad (`PAGE_COLUMN_MAX`, src/theme/pageColumn.ts) until the tablet layouts land.
    supportsTablet: true,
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
  // The Expo (EAS) project this app builds under. Not a secret: `eas init` prints the same ID.
  extra: { eas: { projectId: "8f0b03a4-4055-4c7a-8d6b-dbd9a8ba23f6" } },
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
    ["expo-font", FONTS],
    ["expo-notifications", { enableRemoteNotifications: false }],
    // A tax record's receipt: the camera and the photos, never the microphone (en-GB, as FACE_ID).
    [
      "expo-image-picker",
      {
        cameraPermission: CAMERA_PERMISSION,
        photosPermission: PHOTOS_PERMISSION,
        microphonePermission: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
};

/**
 * Keep Android from restarting MainActivity on system text size (fontScale) and display size
 * (density) changes (E12 S18), so the current route is preserved instead of resetting to Home.
 */
const withActivity: ExportedConfig = withAndroidManifest(baseConfig, (modConfig) => {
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

/** Writes `BACKUP_RULE_FILES` into the app's Android resources. */
const config: ExportedConfig = withDangerousMod(withActivity, [
  "android",
  (modConfig) => {
    const dir = join(modConfig.modRequest.platformProjectRoot, "app/src/main/res/xml");
    mkdirSync(dir, { recursive: true });
    for (const [name, xml] of Object.entries(BACKUP_RULE_FILES)) {
      writeFileSync(join(dir, name), xml);
    }
    return modConfig;
  },
]);

export default config;

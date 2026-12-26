import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExpoConfig } from "expo/config";
import {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
} from "expo/config-plugins";
import type { ExportedConfig } from "expo/config-plugins";

/** The iOS Face ID sentence (E12 S9): neutral en-GB, the same words as `packages/copy/src/accountData.ts`. */
export const FACE_ID_PERMISSION = "Flump uses Face ID to check it is you when you open the app.";

/**
 * iOS's privacy manifest: why the app, or a library built into it, uses the system calls Apple asks
 * a reason for. Expo builds the libraries as static code, whose own manifests Apple does not always
 * read, so theirs are listed here too (appConfig.test.ts holds the list to each library's file).
 */
export const PRIVACY_ACCESSED_API_TYPES = [
  {
    NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
    NSPrivacyAccessedAPITypeReasons: ["CA92.1"],
  },
  {
    NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp",
    NSPrivacyAccessedAPITypeReasons: ["0A2A.1", "3B52.1", "C617.1"],
  },
  {
    NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryDiskSpace",
    NSPrivacyAccessedAPITypeReasons: ["85F4.1", "E174.1"],
  },
  {
    NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategorySystemBootTime",
    NSPrivacyAccessedAPITypeReasons: ["35F9.1"],
  },
];

/** The iOS camera sentence: a tax record's receipt (Self Assessment), neutral en-GB. */
export const CAMERA_PERMISSION = "Flump uses the camera to photograph a receipt for a tax record.";

/** The iOS photo library sentence: a tax record's receipt or a profile picture, neutral en-GB. */
export const PHOTOS_PERMISSION =
  "Flump opens your photos to attach a receipt to a tax record or to choose your profile picture.";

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
 * The Android shared preferences that never leave the phone. Backup is off for the whole app
 * (`allowBackup` below), but from Android 12 some phones still copy an app to a new phone when it
 * is, so the rules stay for that. They leave out expo-secure-store's (the refresh token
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
 * The home screen widgets (F4), off until launch, and not before the gate in
 * docs/legal/legal-pages-review.md, "Follow-ups for engineering". A phone lists every widget a build holds in its
 * own picker, where the rollout flag cannot hide one, so a build has them only when this is set.
 * src/auth/authDeps.ts reads the same switch. On iPhone they also need an App Group on the
 * app's identifier, which the owner adds with the signing values (OS3).
 */
export const homeWidgetsOn = (env: Readonly<Record<string, string | undefined>>) =>
  env.EXPO_PUBLIC_HOME_WIDGETS === "on";

/** Each size on iPhone, and the cells it starts at on Android: 2 by 2, 4 by 2 and 4 by 4. */
const WIDGET_SIZES = {
  small: { family: "systemSmall", minWidth: 110, minHeight: 120, columns: 2, rows: 2 },
  medium: { family: "systemMedium", minWidth: 250, minHeight: 110, columns: 4, rows: 2 },
  large: { family: "systemLarge", minWidth: 250, minHeight: 280, columns: 4, rows: 4 },
} as const;

/** A widget that can show figures: the four share one layout file on each platform. */
function figureWidget(
  name: string,
  displayName: string,
  description: string,
  size: keyof typeof WIDGET_SIZES,
) {
  const { family, minWidth, minHeight, columns, rows } = WIDGET_SIZES[size];
  return {
    name,
    displayName,
    description,
    ios: {
      supportedFamilies: [family],
      initialLayout: "./src/widgets/figureWidgetsApple.tsx",
    },
    android: {
      minWidth,
      minHeight,
      targetCellWidth: columns,
      targetCellHeight: rows,
      resizeMode: "both",
      initialLayout: "./src/widgets/figureWidgetsAndroid.tsx",
    },
  } as const;
}

/**
 * expo-widgets' options. Literals, because Expo reads this file before the workspace packages are
 * built; appConfig.test.ts holds the name and words to src/widgets and src/copy. `initialLayout`
 * draws a widget added before the app has ever been opened.
 */
export const WIDGETS_PLUGIN = {
  enableAndroid: true,
  widgets: [
    {
      name: "FlumpQuickAdd",
      displayName: "Quick add",
      description: "Open your quick actions from your home screen.",
      ios: {
        supportedFamilies: ["systemSmall", "systemMedium"],
        initialLayout: "./src/widgets/quickAddApple.tsx",
      },
      android: {
        minWidth: 250,
        minHeight: 110,
        targetCellWidth: 4,
        targetCellHeight: 2,
        resizeMode: "both",
        initialLayout: "./src/widgets/quickAddAndroid.tsx",
      },
    },
    figureWidget(
      "FlumpOneFigure",
      "One figure",
      "One figure you choose, such as net worth.",
      "small",
    ),
    figureWidget("FlumpWorkTimer", "Work timer", "Whether your work timer is running.", "small"),
    figureWidget(
      "FlumpSavingsGoal",
      "Savings goal",
      "How much is saved towards one goal.",
      "medium",
    ),
    figureWidget(
      "FlumpOverview",
      "Overview",
      "Two figures, your next check-in and two buttons.",
      "large",
    ),
  ],
} as const;

/** The packages/icons glyphs the Android widgets draw, copied in as `flump_widget_<name>`. */
export const WIDGET_GLYPHS = [
  "landmark",
  "receipt",
  "briefcase",
  "calendar-check",
  "credit-card",
  "coins",
  "piggy-bank",
] as const;

/**
 * A packages/icons SVG as an Android vector drawable, in its line form: every part of a glyph is a
 * `<path>`, drawn at the root's stroke weight. The widget tints it, so the colour here is not seen.
 */
export function vectorDrawable(svg: string): string {
  const paths = [...svg.matchAll(/<path\b[^>]*?\sd="([^"]+)"/g)].map(
    ([, d]) => `  <path
    android:pathData="${d}"
    android:strokeColor="@android:color/black"
    android:strokeWidth="2"
    android:strokeLineCap="round"
    android:strokeLineJoin="round" />`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="24dp"
  android:height="24dp"
  android:viewportWidth="24"
  android:viewportHeight="24">
${paths.join("\n")}
</vector>
`;
}

const HOME_WIDGETS_ON = homeWidgetsOn(process.env);

/**
 * The app's id in both stores (owner, 24 December 2026). Neither store lets it change once the app
 * is listed: a different id is a different app, with no way for people to update to it.
 */
const APP_ID = "io.flump.app";

/**
 * Flump mobile app config (E12 S1a). No signing values yet: those are owner step OS3 in
 * docs/audit/plans/E12-mobile-rebuild-plan.md section 11. The EAS project is linked below
 * (`eas init` cannot write to a dynamic config, so the ID is set here by hand).
 */
const baseConfig: ExpoConfig = {
  name: "Flump",
  slug: "flump",
  scheme: "flump",
  version: "1.0.0",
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
    bundleIdentifier: APP_ID,
    // Only the system's own encryption (HTTPS, the secure store, the sealed cache), which Apple
    // exempts, so App Store Connect does not ask again for every build (E12 round 3, OS16).
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
    privacyManifests: { NSPrivacyAccessedAPITypes: PRIVACY_ACCESSED_API_TYPES },
  },
  android: {
    package: APP_ID,
    // Drawing over other apps comes from Expo's template. Flump never does it, and Google asks why.
    blockedPermissions: [
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
    ],
    allowBackup: false,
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
  // expo-secure-store's plugin points Android's backup and device transfer at rules that leave out
  // the secure store (the refresh token). scripts/check-android-backup.ts checks the prebuild
  // output. Both it and expo-local-authentication (app lock, E12 S9) write iOS's Face ID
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
    ...(HOME_WIDGETS_ON ? [["expo-widgets", WIDGETS_PLUGIN] satisfies [string, unknown]] : []),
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

/**
 * MainActivity, told to open a `flump://` link once. Android keeps the link that first started the
 * app with its task, and hands it over again when it brings back an app it had ended (or one
 * reopened from the recents list), so the app's own icon opened an old widget's form. An activity
 * brought back has a saved state, or the history flag, and drops the link. A link that arrives with
 * it comes separately, before there is any JavaScript to hear it, so it becomes the one read at the
 * start.
 */
export function openLinksOnce(mainActivity: string): string {
  if (mainActivity.includes("setData(null)")) {
    return mainActivity;
  }
  const create = "    super.onCreate(null)\n  }\n";
  if (!mainActivity.includes(create) || mainActivity.includes("onNewIntent")) {
    throw new Error(
      "Expo's MainActivity has changed: look again at openLinksOnce in app.config.ts",
    );
  }
  return mainActivity
    .replace(
      "import android.os.Build\n",
      "import android.content.Intent\nimport android.os.Build\n",
    )
    .replace(
      create,
      `    val fromHistory = (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    if (savedInstanceState != null || fromHistory) {
      intent = Intent(intent).setData(null)
    }
${create}
  override fun onNewIntent(intent: Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }
`,
    );
}

const withLinksOnce: ExportedConfig = withMainActivity(withActivity, (modConfig) => {
  modConfig.modResults.contents = openLinksOnce(modConfig.modResults.contents);
  return modConfig;
});

/** "FlumpQuickAdd" as expo-widgets names its Android files: "flump_quick_add". */
export const widgetResource = (name: string) =>
  name.replaceAll(/(?<=[a-z])(?=[A-Z])/g, "_").toLowerCase();

/** The Android resources behind each widget's picture in the phone's widget list. */
const WIDGET_RESOURCES = "assets/android-widgets";

/**
 * A widget's Android description, as expo-widgets writes it, with two things it has no option for:
 * its picture in the phone's widget list, and a redraw each hour. Android tells no widget that the
 * phone went dark, so without the redraw it keeps its old colours until Flump is next opened.
 */
export function widgetInfo(xml: string, resource: string): string {
  const never = 'android:updatePeriodMillis="0"';
  if (!xml.includes(never)) {
    throw new Error("expo-widgets' description has changed: look again at widgetInfo");
  }
  return xml.replace(
    never,
    `android:updatePeriodMillis="3600000"\n  android:previewLayout="@layout/${resource}_preview"`,
  );
}

/** Writes `BACKUP_RULE_FILES`, and the widgets' glyphs and pictures, into the app's Android resources. */
const config: ExportedConfig = withDangerousMod(withLinksOnce, [
  "android",
  (modConfig) => {
    const res = join(modConfig.modRequest.platformProjectRoot, "app/src/main/res");
    const write = (folder: string, name: string, xml: string) => {
      mkdirSync(join(res, folder), { recursive: true });
      writeFileSync(join(res, folder, name), xml);
    };
    for (const [name, xml] of Object.entries(BACKUP_RULE_FILES)) {
      write("xml", name, xml);
    }
    const glyphs = join(modConfig.modRequest.projectRoot, "../../packages/icons/svg");
    for (const glyph of HOME_WIDGETS_ON ? WIDGET_GLYPHS : []) {
      const svg = readFileSync(join(glyphs, `${glyph}.svg`), "utf8");
      write("drawable", `flump_widget_${glyph.replaceAll("-", "_")}.xml`, vectorDrawable(svg));
    }
    if (HOME_WIDGETS_ON) {
      cpSync(join(modConfig.modRequest.projectRoot, WIDGET_RESOURCES), res, { recursive: true });
      for (const { name } of WIDGETS_PLUGIN.widgets) {
        const resource = widgetResource(name);
        const file = `${resource}_info.xml`;
        write("xml", file, widgetInfo(readFileSync(join(res, "xml", file), "utf8"), resource));
      }
    }
    return modConfig;
  },
]);

export default config;

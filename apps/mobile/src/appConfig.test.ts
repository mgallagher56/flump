import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { FACE_ID_PERMISSION as COPY_FACE_ID_PERMISSION } from "@flump/copy/accountData";
import { dark, light } from "@flump/tokens/native";
import type { AndroidManifest } from "expo/config-plugins";
import config, {
  BACKUP_EXCLUDED_PREFERENCES,
  BACKUP_RULE_FILES,
  CAMERA_PERMISSION,
  FACE_ID_PERMISSION,
  FONTS,
  PHOTOS_PERMISSION,
  PRIVACY_ACCESSED_API_TYPES,
  homeWidgetsOn,
  openLinksOnce,
  ICON_BACKGROUND,
  SPLASH,
  SPLASH_BACKGROUND,
  vectorDrawable,
  WIDGET_GLYPHS,
  WIDGETS_PLUGIN,
  widgetInfo,
  widgetResource,
} from "../app.config";
import { FIGURE_WIDGETS_COPY, QUICK_ADD_WIDGET_COPY } from "./copy/homeWidgets";
import { HEADING_FONT } from "./theme/textStyle";
import { FIGURE_WIDGETS } from "./widgets/figureResting";
import { QUICK_ACTION_ART } from "./widgets/quickAddContent";
import { QUICK_ADD_WIDGET } from "./widgets/quickAddResting";

/** How many pieces a backup rule file falls into at this file's exclude line: one more than its count. */
const excludeParts = (file: string, name: string) =>
  BACKUP_RULE_FILES[file]?.split(`<exclude domain="sharedpref" path="${name}.xml"/>`).length;

/** The Android files behind the pictures in the phone's widget list. */
const PICTURES = resolve(__dirname, "../assets/android-widgets");

/** Every installed package once: bun links them all here, those the app gets through others too. */
const PACKAGES = resolve(__dirname, "../../../node_modules/.bun/node_modules");

/** What each native library's own `PrivacyInfo.xcprivacy` says it calls, and why. */
function libraryPrivacyManifests() {
  const packages = readdirSync(PACKAGES).flatMap((name) =>
    name === "@expo" || name === "@react-native"
      ? readdirSync(join(PACKAGES, name)).map((inner) => join(name, inner))
      : /^(expo|react-native)/.test(name)
        ? [name]
        : [],
  );
  const files = packages.flatMap((name) =>
    readdirSync(join(PACKAGES, name), { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith("PrivacyInfo.xcprivacy") && !path.includes("node_modules"))
      .map((path) => join(name, path)),
  );
  return files.map((file) => {
    const xml = readFileSync(join(PACKAGES, file), "utf8");
    const types = [...xml.matchAll(/<dict>(?:(?!<dict>)[\s\S])*?<\/dict>/g)].flatMap(([entry]) => {
      const type = /<string>(NSPrivacyAccessedAPICategory\w+)<\/string>/.exec(entry)?.[1];
      const reasons = [...entry.matchAll(/<string>([0-9A-Z]{4}\.\d)<\/string>/g)].flatMap(
        ([, r]) => r ?? [],
      );
      return type ? [[type, reasons] as const] : [];
    });
    return { file, types };
  });
}

const options = (name: string) =>
  (config.plugins ?? []).find((plugin) => Array.isArray(plugin) && plugin[0] === name)?.[1];

describe("app.config (E12 S9)", () => {
  it("both plugins that write iOS's Face ID sentence get the one neutral sentence from the copy", () => {
    expect(FACE_ID_PERMISSION).toBe(COPY_FACE_ID_PERMISSION);
    expect(options("expo-local-authentication")).toEqual({ faceIDPermission: FACE_ID_PERMISSION });
    expect(options("expo-secure-store")).toEqual({
      configureAndroidBackup: true,
      faceIDPermission: FACE_ID_PERMISSION,
    });
    expect(options("expo-notifications")).toEqual({ enableRemoteNotifications: false });
  });

  it("the image picker asks for the camera and photos in en-GB, for receipts and a profile picture, and never the microphone", () => {
    expect(options("expo-image-picker")).toEqual({
      cameraPermission: "Flump uses the camera to photograph a receipt for a tax record.",
      photosPermission:
        "Flump opens your photos to attach a receipt to a tax record or to choose your profile picture.",
      microphonePermission: false,
    });
    expect([CAMERA_PERMISSION, PHOTOS_PERMISSION].join(" ")).not.toMatch(/—|!|&/);
  });

  it("answers Apple's encryption question once, for every build", () => {
    expect(config.ios?.infoPlist).toEqual({ ITSAppUsesNonExemptEncryption: false });
  });

  it("never asks Android to draw over other apps", () => {
    expect(config.android?.blockedPermissions).toContain("android.permission.SYSTEM_ALERT_WINDOW");
  });

  it("never asks Android to read the phone's files, but keeps the write access the camera needs on Android 9 and earlier", () => {
    expect(config.android?.blockedPermissions).toContain(
      "android.permission.READ_EXTERNAL_STORAGE",
    );
    expect(config.android?.blockedPermissions).not.toContain(
      "android.permission.WRITE_EXTERNAL_STORAGE",
    );
  });

  it("gives Apple every reason a library in the app gives for its system calls", () => {
    const declared = new Map(
      PRIVACY_ACCESSED_API_TYPES.map((entry) => [
        entry.NSPrivacyAccessedAPIType,
        entry.NSPrivacyAccessedAPITypeReasons,
      ]),
    );
    expect(config.ios?.privacyManifests).toEqual({
      NSPrivacyAccessedAPITypes: PRIVACY_ACCESSED_API_TYPES,
    });
    const manifests = libraryPrivacyManifests();
    // Expo's own file and storage modules at the least: an empty search would prove nothing.
    expect(manifests.length).toBeGreaterThan(5);
    for (const { file, types } of manifests) {
      for (const [type, reasons] of types) {
        expect({
          file,
          type,
          missing: reasons.filter((r) => !declared.get(type)?.includes(r)),
        }).toEqual({ file, type, missing: [] });
      }
    }
  });

  it("the sentence says what Face ID does and claims nothing more", () => {
    expect(FACE_ID_PERMISSION).not.toMatch(/encrypt|protect|secure|account|!/i);
  });
});

describe("app.config store id (owner, 24 December 2026)", () => {
  // Written out here: once listed it can never change, so an edit must fail a test.
  const STORE_ID = "io.flump.app";

  it("is the same in both stores", () => {
    expect(config.android?.package).toBe(STORE_ID);
    expect(config.ios?.bundleIdentifier).toBe(STORE_ID);
  });

  it("is the app every end-to-end flow opens", () => {
    const e2e = resolve(__dirname, "../e2e");
    const flows = ["flows", "flows-tablet", "subflows"].flatMap((folder) =>
      readdirSync(join(e2e, folder)).map((file) => join(e2e, folder, file)),
    );
    expect(flows.length).toBeGreaterThan(0);
    const others = flows.filter(
      (file) => !readFileSync(file, "utf8").includes(`\nappId: ${STORE_ID}\n`),
    );
    expect(others).toEqual([]);
  });
});

describe("app.config Android backup rules", () => {
  it("turns Android's backup off", () => {
    expect(config.android?.allowBackup).toBe(false);
  });

  it("replaces both of expo-secure-store's rule files, by the names its plugin gives the manifest", () => {
    const library = resolve(
      require.resolve("expo-secure-store/package.json"),
      "../android/src/main/res/xml",
    );
    expect(Object.keys(BACKUP_RULE_FILES)).toEqual([
      "secure_store_backup_rules.xml",
      "secure_store_data_extraction_rules.xml",
    ]);
    for (const name of Object.keys(BACKUP_RULE_FILES)) {
      expect(existsSync(resolve(library, name))).toBe(true);
    }
  });

  it("leaves the secure store and the widget's preferences out of every section", () => {
    expect(BACKUP_EXCLUDED_PREFERENCES).toEqual(["SecureStore", "expo.modules.widgets"]);
    for (const name of BACKUP_EXCLUDED_PREFERENCES) {
      // One section in the older file, two (cloud backup, device transfer) in the newer one.
      expect(excludeParts("secure_store_backup_rules.xml", name)).toBe(1 + 1);
      expect(excludeParts("secure_store_data_extraction_rules.xml", name)).toBe(2 + 1);
    }
  });
});

/** A PNG's width and height, from its header. */
const size = (file: string) => {
  const png = readFileSync(resolve(__dirname, "..", file));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

describe("app.config icon (logo K2, 27 Nov 2026)", () => {
  it("points at 1024 square PNGs that exist", () => {
    const files = [config.icon, config.android?.adaptiveIcon?.foregroundImage];
    for (const file of files) {
      expect(file).toBeDefined();
      expect(existsSync(resolve(__dirname, "..", file ?? ""))).toBe(true);
      expect(size(file ?? "")).toEqual([1024, 1024]);
    }
  });

  it("sits on the Midnight canvas", () => {
    expect(ICON_BACKGROUND).toBe(dark.colors["surface.canvas"]);
    expect(config.android?.adaptiveIcon?.backgroundColor).toBe(ICON_BACKGROUND);
  });
});

describe("app.config splash screen (basics sweep, 9 Dec 2026)", () => {
  it("is set through expo-splash-screen with the light and dark images, which exist", () => {
    expect(options("expo-splash-screen")).toBe(SPLASH);
    for (const file of [SPLASH.image, SPLASH.dark.image]) {
      expect(existsSync(resolve(__dirname, "..", file))).toBe(true);
      expect(size(file)).toEqual([1024, 1024]);
    }
  });

  it("on Android fills the SplashScreen API's 288 dp icon square, as the generator assumes", () => {
    expect(SPLASH.android.imageWidth).toBe(288);
    // generate-app-icons.ts fits the drawing to the 192 dp circle of a 288 dp square; a narrower
    // image would shrink it again, a wider one would crop it.
    expect(
      readFileSync(resolve(__dirname, "../../e2e/scripts/generate-app-icons.ts"), "utf8"),
    ).toContain("(192 / 288)");
  });

  it("sits on each theme's canvas", () => {
    expect(SPLASH.backgroundColor).toBe(light.colors["surface.canvas"]);
    expect(SPLASH.dark.backgroundColor).toBe(dark.colors["surface.canvas"]);
    expect(SPLASH_BACKGROUND.light).toBe(light.colors["surface.canvas"]);
  });
});

function sampleManifest(configChanges?: string): AndroidManifest {
  return {
    manifest: {
      $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
      queries: [],
      application: [
        {
          $: { "android:name": ".MainApplication" },
          activity: [
            {
              $:
                configChanges === undefined
                  ? { "android:name": ".MainActivity" }
                  : { "android:name": ".MainActivity", "android:configChanges": configChanges },
            },
          ],
        },
      ],
    },
  };
}

async function runManifestMod(manifest: AndroidManifest) {
  const manifestMod = config.mods?.android?.manifest;
  expect(manifestMod).toBeDefined();
  return manifestMod?.({
    ...config,
    modResults: manifest,
    modRawConfig: config,
    modRequest: {
      projectRoot: "/tmp/flump-test",
      platformProjectRoot: "/tmp/flump-test/android",
      modName: "manifest",
      platform: "android",
      introspect: false,
    },
  });
}

describe("app.config Android fontScale and density (E12 S18)", () => {
  it("adds fontScale and density to MainActivity android:configChanges and keeps existing values", async () => {
    const manifest = sampleManifest(
      "keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode",
    );
    await runManifestMod(manifest);
    const configChanges =
      manifest.manifest.application?.[0]?.activity?.[0]?.$["android:configChanges"] ?? "";
    const values = configChanges.split("|");
    expect(values).toEqual([
      "keyboard",
      "keyboardHidden",
      "orientation",
      "screenSize",
      "screenLayout",
      "uiMode",
      "fontScale",
      "density",
    ]);
  });

  it("does not duplicate fontScale or density when already present in android:configChanges", async () => {
    const manifest = sampleManifest("keyboard|fontScale|orientation");
    await runManifestMod(manifest);
    const configChanges =
      manifest.manifest.application?.[0]?.activity?.[0]?.$["android:configChanges"] ?? "";
    const values = configChanges.split("|");
    expect(values).toEqual(["keyboard", "fontScale", "orientation", "density"]);
    expect(values.filter((v) => v === "fontScale")).toHaveLength(1);
    expect(values.filter((v) => v === "density")).toHaveLength(1);

    const both = sampleManifest("keyboard|fontScale|density|orientation");
    await runManifestMod(both);
    const bothChanges =
      both.manifest.application?.[0]?.activity?.[0]?.$["android:configChanges"] ?? "";
    const bothValues = bothChanges.split("|");
    expect(bothValues).toEqual(["keyboard", "fontScale", "density", "orientation"]);
    expect(bothValues.filter((v) => v === "fontScale")).toHaveLength(1);
    expect(bothValues.filter((v) => v === "density")).toHaveLength(1);
  });

  it("sets android:configChanges to fontScale|density when missing on MainActivity", async () => {
    const manifest = sampleManifest();
    await runManifestMod(manifest);
    const configChanges =
      manifest.manifest.application?.[0]?.activity?.[0]?.$["android:configChanges"];
    expect(configChanges).toBe("fontScale|density");
  });
});

describe("app.config tablets (tablet plan, owner pick 11 Dec 2026)", () => {
  it("is one universal app: it runs on iPad as itself, not as a scaled iPhone app", () => {
    expect(config.ios?.supportsTablet).toBe(true);
    // Left out, Expo writes UIRequiresFullScreen false and all four iPad orientations, which App
    // Store multitasking needs; iOS 27 ignores the key anyway.
    expect(config.ios?.requireFullScreen).toBeUndefined();
  });

  it("phones stay in portrait; the FlumpDevice package lifts the lock on Android tablets", () => {
    expect(config.orientation).toBe("portrait");
    const dir = resolve(
      __dirname,
      "../modules/flump-device/android/src/main/java/expo/modules/flumpdevice",
    );
    const pkg = readFileSync(resolve(dir, "FlumpDevicePackage.kt"), "utf8");
    // Expo autolinking finds a package only by this file name ending and this import.
    expect(pkg).toMatch(/\bimport\s+expo\.modules\.core\.interfaces\.Package\b/);
    expect(pkg).toContain("TabletOrientation.apply(activity)");
    expect(readFileSync(resolve(dir, "TabletOrientation.kt"), "utf8")).toContain(
      "TABLET_SMALLEST_WIDTH_DP = 600",
    );
  });
});

/** The font file's family name (OpenType `name` table, name 16), which iOS finds it by. */
function familyOf(path: string): string | undefined {
  const file = readFileSync(join(__dirname, "..", path));
  for (let i = 0; i < file.readUInt16BE(4); i += 1) {
    const entry = 12 + i * 16;
    if (file.toString("latin1", entry, entry + 4) === "name") {
      const table = file.readUInt32BE(entry + 8);
      for (let n = 0; n < file.readUInt16BE(table + 2); n += 1) {
        const record = table + 6 + n * 12;
        if (file.readUInt16BE(record) === 3 && file.readUInt16BE(record + 6) === 16) {
          const start = table + file.readUInt16BE(table + 4) + file.readUInt16BE(record + 10);
          const words = file.subarray(start, start + file.readUInt16BE(record + 8));
          return Buffer.from(words).swap16().toString("utf16le");
        }
      }
    }
  }
  return undefined;
}

describe("the headings' font", () => {
  it("is built into both apps under the one name the text styles ask for", () => {
    const [android] = FONTS.android.fonts;
    expect(android?.fontFamily).toBe(HEADING_FONT);
    expect(android?.fontDefinitions.map(({ weight }) => weight)).toEqual([600, 700]);
    expect(FONTS.ios.fonts).toEqual(android?.fontDefinitions.map(({ path }) => path));
    expect(FONTS.ios.fonts.map(familyOf)).toEqual([HEADING_FONT, HEADING_FONT]);
  });
});

const captures = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, found]) => found);

describe("app.config home screen widgets (F4)", () => {
  it("builds no widget unless the switch is on, as the phone's own picker lists every one", () => {
    expect(options("expo-widgets")).toBeUndefined();
    expect(homeWidgetsOn({})).toBe(false);
    expect(homeWidgetsOn({ EXPO_PUBLIC_HOME_WIDGETS: "off" })).toBe(false);
    expect(homeWidgetsOn({ EXPO_PUBLIC_HOME_WIDGETS: "on" })).toBe(true);
  });

  it("names each widget as the app draws it and the copy says it", () => {
    expect(
      WIDGETS_PLUGIN.widgets.map(({ name, displayName, description }) => ({
        name,
        displayName,
        description,
      })),
    ).toEqual([
      {
        name: QUICK_ADD_WIDGET,
        displayName: QUICK_ADD_WIDGET_COPY.title,
        description: QUICK_ADD_WIDGET_COPY.description,
      },
      ...(["oneFigure", "workTimer", "savingsGoal", "overview"] as const).map((key) => ({
        name: FIGURE_WIDGETS[key],
        displayName: FIGURE_WIDGETS_COPY[key].title,
        description: FIGURE_WIDGETS_COPY[key].description,
      })),
    ]);
    for (const { ios, android } of WIDGETS_PLUGIN.widgets) {
      for (const { initialLayout } of [ios, android]) {
        expect(existsSync(resolve(__dirname, "..", initialLayout))).toBe(true);
      }
    }
  });

  it("copies in a drawing for every quick action, with every part of its glyph", () => {
    const drawn = Object.values(QUICK_ACTION_ART).map((art) => art.glyph);
    expect(new Set(WIDGET_GLYPHS)).toEqual(new Set(drawn));
    for (const glyph of WIDGET_GLYPHS) {
      const svg = readFileSync(
        resolve(__dirname, `../../../packages/icons/svg/${glyph}.svg`),
        "utf8",
      );
      expect(captures(vectorDrawable(svg), /pathData="([^"]+)"/g)).toEqual(
        captures(svg, /\sd="([^"]+)"/g),
      );
      // Only paths are carried over: another shape would be lost from the drawing.
      expect(svg.match(/<(?!\/|svg|path)\w+/)).toBeNull();
    }
  });

  it("gives each widget its picture in the phone's list and an hourly redraw", () => {
    const xml = '<appwidget-provider\n  android:updatePeriodMillis="0" />';
    for (const { name } of WIDGETS_PLUGIN.widgets) {
      const resource = widgetResource(name);
      const info = widgetInfo(xml, resource);
      expect(info).toContain('android:updatePeriodMillis="3600000"');
      expect(info).toContain(`android:previewLayout="@layout/${resource}_preview"`);
      expect(existsSync(join(PICTURES, `layout/${resource}_preview.xml`))).toBe(true);
    }
    expect(() => widgetInfo("<appwidget-provider />", "flump_x")).toThrow(/look again/);
  });

  it.each([
    ["values", light],
    ["values-night", dark],
  ])("draws those pictures in the theme's own colours (%s)", (folder, { colors }) => {
    const xml = readFileSync(join(PICTURES, folder, "flump_widget_preview_colours.xml"), "utf8");
    const found = [...xml.matchAll(/name="flump_widget_(\w+)">([^<]+)</g)];
    expect(Object.fromEntries(found.map(([, name, value]) => [name, value]))).toEqual({
      card: colors["surface.card"],
      hero: colors["surface.hero"],
      on_hero: colors["text.onHero"],
      ink: colors["text.primary"],
      muted: colors["text.muted"],
      figure: colors["text.heroFigure"],
      mark: colors.primary,
      tile: colors["primary.subtle"],
      track: colors["surface.tint.teal"],
      button: colors["primary.solid"],
      on_button: colors["primary.foreground"],
    });
  });
});

describe("app.config MainActivity (links open once)", () => {
  // The parts of Expo's template that the change stands on.
  const TEMPLATE = `package io.flump.app

import android.os.Build
import android.os.Bundle

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

  it("drops the first link when Android brings the app back, and keeps a new one", () => {
    const changed = openLinksOnce(TEMPLATE);
    expect(changed).toContain("import android.content.Intent\n");
    expect(changed.indexOf("setData(null)")).toBeLessThan(changed.indexOf("super.onCreate(null)"));
    expect(changed).toContain("savedInstanceState != null || fromHistory");
    expect(changed).toMatch(/onNewIntent\(intent: Intent\) \{\n {4}setIntent\(intent\)/);
    // A second prebuild over the same folder changes nothing more.
    expect(openLinksOnce(changed)).toBe(changed);
  });

  it("stops the build if Expo's own file changes shape", () => {
    expect(() => openLinksOnce("class MainActivity")).toThrow(/look again/);
  });
});

/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * nativeClock.ts calls the app's own FlumpDevice module (modules/flump-device) by name. Its native
 * sources once went untracked (an unanchored `ios/` and `android/` in apps/mobile/.gitignore), so
 * a fresh checkout would have built without the module and the app lock would have silently lost
 * its monotonic clock. Fail here if a module the config names has no source, a source is not
 * tracked by git, or the name or call drifts from what nativeClock.ts uses.
 */
const moduleDir = join(__dirname, "..", "..", "modules", "flump-device");

interface ExpoModuleConfig {
  platforms: Array<string>;
  apple: { modules: Array<string> };
  android: { modules: Array<string> };
}

function isStringArray(value: unknown): value is Array<string> {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function hasModules(value: unknown): value is { modules: Array<string> } {
  return (
    typeof value === "object" &&
    value !== null &&
    "modules" in value &&
    isStringArray(value.modules)
  );
}

function isModuleConfig(value: unknown): value is ExpoModuleConfig {
  return (
    typeof value === "object" &&
    value !== null &&
    "platforms" in value &&
    isStringArray(value.platforms) &&
    "apple" in value &&
    hasModules(value.apple) &&
    "android" in value &&
    hasModules(value.android)
  );
}

const parsed: unknown = JSON.parse(
  readFileSync(join(moduleDir, "expo-module.config.json"), "utf8"),
);
if (!isModuleConfig(parsed)) {
  throw new Error("modules/flump-device/expo-module.config.json has an unexpected shape");
}
const config = parsed;
const appleModules = config.apple.modules;
const androidModules = config.android.modules;

/** Every source file the config's modules need, relative to the module folder. */
function expectedSources(): Array<string> {
  const apple = appleModules.map((name) => `ios/${name}.swift`);
  const android = androidModules.map(
    (fqcn) => `android/src/main/java/${fqcn.replaceAll(".", "/")}.kt`,
  );
  return [...apple, ...android, "ios/FlumpDevice.podspec", "android/build.gradle"];
}

describe("the FlumpDevice native module's sources", () => {
  it("names an Apple and an Android module", () => {
    expect(config.platforms).toEqual(expect.arrayContaining(["apple", "android"]));
    expect(appleModules.length).toBeGreaterThan(0);
    expect(androidModules.length).toBeGreaterThan(0);
  });

  it.each(expectedSources())("has %s on disk", (file) => {
    expect(existsSync(join(moduleDir, file))).toBe(true);
  });

  it("has every source tracked by git, so a fresh checkout builds with the module", () => {
    const tracked = execFileSync("git", ["ls-files", "--", "."], {
      cwd: moduleDir,
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);
    expect(tracked).toEqual(expect.arrayContaining(expectedSources()));
  });

  it("is named FlumpDevice with elapsedRealtimeMs on both platforms, as nativeClock.ts calls it", () => {
    for (const file of expectedSources().filter((f) => /\.(swift|kt)$/.test(f))) {
      const source = readFileSync(join(moduleDir, file), "utf8");
      expect(source).toMatch(/Name\(\s*"FlumpDevice"\s*\)/);
      expect(source).toMatch(/Function\(\s*"elapsedRealtimeMs"\s*\)/);
    }
  });

  it("has focusScreenReader on Android, on the main thread, as focusScreenReader.ts calls it", () => {
    const folder = "android/src/main/java/expo/modules/flumpdevice";
    const read = (file: string) => readFileSync(join(moduleDir, folder, file), "utf8");
    expect(read("FlumpDeviceModule.kt")).toMatch(
      /AsyncFunction\("focusScreenReader"\) \{ viewTag: Int ->[\s\S]*?ScreenReaderFocus\.moveTo\([\s\S]*?\}\.runOnQueue\(Queues\.MAIN\)/,
    );
    expect(read("ScreenReaderFocus.kt")).toContain("ACTION_ACCESSIBILITY_FOCUS");
  });

  it("has the view round a drag handle on Android, as dragTouch.ts asks for it", () => {
    const folder = "android/src/main/java/expo/modules/flumpdevice";
    const read = (file: string) => readFileSync(join(moduleDir, folder, file), "utf8");
    expect(read("FlumpDeviceModule.kt")).toMatch(
      /Constant\("hasDragTouch"\) \{ true \}\s+View\(DragTouchView::class\)/,
    );
    expect(read("DragTouchView.kt")).toContain("requestDisallowInterceptTouchEvent(true)");
  });
});

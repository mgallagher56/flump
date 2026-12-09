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
  apple?: { modules: Array<string> };
  android?: { modules: Array<string> };
}

const config = JSON.parse(
  readFileSync(join(moduleDir, "expo-module.config.json"), "utf8"),
) as ExpoModuleConfig;

/** Every source file the config's modules need, relative to the module folder. */
function expectedSources(): Array<string> {
  const apple = (config.apple?.modules ?? []).map((name) => `ios/${name}.swift`);
  const android = (config.android?.modules ?? []).map(
    (fqcn) => `android/src/main/java/${fqcn.replaceAll(".", "/")}.kt`,
  );
  return [...apple, ...android, "ios/FlumpDevice.podspec", "android/build.gradle"];
}

describe("the FlumpDevice native module's sources", () => {
  it("names an Apple and an Android module", () => {
    expect(config.platforms).toEqual(expect.arrayContaining(["apple", "android"]));
    expect(config.apple?.modules.length).toBeGreaterThan(0);
    expect(config.android?.modules.length).toBeGreaterThan(0);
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
});

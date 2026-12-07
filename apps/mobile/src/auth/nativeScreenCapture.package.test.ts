/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * nativeScreenCapture.ts calls expo-screen-capture's native module by name, under its JS wrappers,
 * so nothing type-checks those names against the package. Read the installed package's source:
 * a version bump that renames the module or either call fails here, not silently on a phone
 * (where `requireOptionalNativeModule` would return null, or the call would throw).
 */
const packageDir = dirname(require.resolve("expo-screen-capture/package.json"));

/** Every file under `dir` whose name ends with one of `extensions`. */
function sourcesUnder(dir: string, extensions: ReadonlyArray<string>): Array<string> {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => extensions.some((ext) => file.endsWith(ext)))
    .map((file) => readFileSync(join(dir, file), "utf8"));
}

describe("expo-screen-capture's native module, as nativeScreenCapture.ts calls it", () => {
  const android = sourcesUnder(join(packageDir, "android", "src"), [".kt", ".java"]).join("\n");
  const js = sourcesUnder(join(packageDir, "build"), [".js"]).join("\n");

  it("reads some Android and JS source, so an empty read cannot pass", () => {
    expect(android.length).toBeGreaterThan(0);
    expect(js.length).toBeGreaterThan(0);
  });

  it("is still named ExpoScreenCapture, on Android and in the package's own JS lookup", () => {
    expect(android).toMatch(/Name\(\s*"ExpoScreenCapture"\s*\)/);
    expect(js).toMatch(/requireNativeModule\(\s*['"]ExpoScreenCapture['"]\s*\)/);
  });

  it.each(["preventScreenCapture", "allowScreenCapture"])(
    "still defines the native call %s on Android",
    (name) => {
      expect(android).toMatch(new RegExp(`AsyncFunction(<[^>]*>)?\\(\\s*"${name}"\\s*\\)`));
    },
  );
});

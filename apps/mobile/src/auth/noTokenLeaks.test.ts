/**
 * Storage design condition (coordinator, 25 November 2026): no token value reaches the console, an
 * error message or crash reporting. The app has no logging at all, and this keeps it so: any
 * console call in a source file under src or app, or a crash reporter, fails here. The runtime
 * side (no token in any console output, thrown message or state across real flows) is checked in
 * e2e/fixture-server/session.integration.test.ts.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Every source folder of the app, not only the code that holds tokens (S18 security review): a
 * token passes through screens too (Connect AI's one-time token), so no source file may log.
 */
const SOURCE_DIRS = ["src", "app"];

function sourceFiles(dir: string): Array<string> {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const root = resolve(__dirname, "../..");
const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(root, dir)));

describe("no token logging", () => {
  it("finds every source file, the ones that hold tokens among them", () => {
    const names = files.map((f) => f.slice(root.length + 1));
    expect(names).toEqual(
      expect.arrayContaining([
        "src/auth/session.ts",
        "src/data/workos.ts",
        "src/screens/ConnectAi/ConnectAi.tsx",
        "app/_layout.tsx",
      ]),
    );
  });

  it.each(files.map((f) => [f.slice(root.length + 1), f]))(
    "%s has no console call",
    (_name, path) => {
      expect(readFileSync(path, "utf8")).not.toMatch(/\bconsole\s*\./);
    },
  );

  it("no crash reporter is installed yet (Sentry comes with S18, after the scrubber tests)", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => /sentry|bugsnag|crashlytics/i.test(d))).toEqual([]);
  });
});

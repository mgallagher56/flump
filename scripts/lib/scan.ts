import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export const repoRoot = resolve(import.meta.dir, "../..");
export const SCAN_DIRS = ["packages/ui/src", "apps/web/app", "apps/marketing/src"];
/** The Expo app (E12): its routes and its source. */
export const MOBILE_SCAN_DIRS = ["apps/mobile/app", "apps/mobile/src"];
/**
 * Web, marketing and mobile together. The design token, tabular number, style literal, icon and
 * number input checks scan all of it (mobile since E12 S1b).
 */
export const UI_SCAN_DIRS = [...SCAN_DIRS, ...MOBILE_SCAN_DIRS];
// Files that legitimately define primitives/hex. The token source moved to packages/tokens
// (outside SCAN_DIRS); packages/ui/src/tokens now only re-exports it.
const TOKEN_DEFINITION_FILES = new Set([
  "packages/tokens/src/index.ts",
  "packages/tokens/src/elevation.ts",
]);
const SKIP_DIRS = new Set(["node_modules", "styled-system", "dist", "build", ".storybook"]);
const SKIP_FILE = /\.(?:test|spec|stories)\.tsx?$|\.d\.ts$/;

export function shouldSkip(relPath: string): boolean {
  return !/\.tsx?$/.test(relPath) || SKIP_FILE.test(relPath) || TOKEN_DEFINITION_FILES.has(relPath);
}

export function collectFiles(root = repoRoot, dirs = SCAN_DIRS): Array<string> {
  const out: Array<string> = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (!SKIP_DIRS.has(name)) {
          walk(full);
        }
      } else {
        const rel = relative(root, full).split("\\").join("/");
        if (!shouldSkip(rel)) {
          out.push(rel);
        }
      }
    }
  };
  for (const d of dirs) {
    try {
      walk(join(root, d));
    } catch {
      // A missing directory has nothing to scan.
    }
  }
  return out.sort();
}

/**
 * Files git tracks (the index) under `dirs`, or the whole tree with no dirs. Untracked and ignored
 * local files are never listed, so a ratchet gives the same answer on every machine and in CI.
 * A tracked file deleted in the working tree is left out.
 */
export function trackedFiles(root = repoRoot, dirs: Array<string> = []): Array<string> {
  return execFileSync("git", ["ls-files", "-z", "--cached", "--", ...dirs], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter((rel) => rel !== "" && existsSync(join(root, rel)))
    .sort();
}

/** collectFiles over tracked files only: same skips, but untracked local files never count. */
export function collectTrackedFiles(root = repoRoot, dirs = SCAN_DIRS): Array<string> {
  return trackedFiles(root, dirs).filter(
    (rel) => !shouldSkip(rel) && !rel.split("/").some((part) => SKIP_DIRS.has(part)),
  );
}

export function readSource(root: string, rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

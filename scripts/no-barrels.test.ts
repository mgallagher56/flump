/**
 * AGENTS.md section 1, no barrels (owner, 9 December 2026): the UI source trees hold no `index.ts`
 * or `index.tsx` barrel. A component directory never has one, and elsewhere an index that only
 * re-exports is allowed only as a package entry point named in a workspace `package.json`
 * `exports` map (the `@repo/ui` entry and its `./calculators`, `./tools` and `./testing` subpaths).
 * Expo Router's route files under `apps/mobile/app` are routes, not barrels, so it is not scanned.
 */
import { afterAll, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "..");
export const BARREL_SCAN_DIRS = [
  "packages/ui/src",
  "apps/web/app",
  "apps/marketing/src",
  "apps/mobile/src",
];
const SKIP_DIRS = new Set(["node_modules", "styled-system", "dist", "build"]);
const INDEX_FILE = /^index\.tsx?$/;

/** True when the file holds only `export ... from` statements (and comments). */
export function isReexportOnly(source: string): boolean {
  const code = source
    .replaceAll(/\/\*[\s\S]*?\*\//g, "")
    .replaceAll(/\/\/[^\n]*/g, "")
    .replaceAll(
      /export\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s+from\s+(["'])[^"']+\1\s*;?/g,
      "",
    );
  return code.trim() === "" && source.trim() !== "";
}

/** Index files a workspace package.json `exports` map names, relative to `root`. */
function packageEntryPoints(root: string): Set<string> {
  const out = new Set<string>();
  for (const dir of ["packages", "apps"]) {
    const base = join(root, dir);
    if (!existsSync(base)) {
      continue;
    }
    for (const name of readdirSync(base)) {
      const pkgPath = join(base, name, "package.json");
      if (!existsSync(pkgPath)) {
        continue;
      }
      const exp = JSON.parse(readFileSync(pkgPath, "utf8")).exports;
      const values: Array<unknown> = [];
      const flatten = (v: unknown) => {
        if (typeof v === "string") {
          values.push(v);
        } else if (v && typeof v === "object") {
          Object.values(v).forEach(flatten);
        }
      };
      flatten(exp);
      for (const v of values) {
        if (typeof v === "string" && /(^|\/)index\.tsx?$/.test(v)) {
          out.add(
            relative(root, join(base, name, v))
              .split("\\")
              .join("/"),
          );
        }
      }
    }
  }
  return out;
}

/** Every barrel under the scanned trees of `root`, with the reason it is one. */
export function findBarrels(root: string, dirs = BARREL_SCAN_DIRS): Array<string> {
  const entries = packageEntryPoints(root);
  const found: Array<string> = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (!SKIP_DIRS.has(name)) {
          walk(full);
        }
        continue;
      }
      if (!INDEX_FILE.test(name)) {
        continue;
      }
      const rel = relative(root, full).split("\\").join("/");
      const parent = basename(dirname(full));
      const siblings = readdirSync(dirname(full));
      if (
        /^[A-Z]/.test(parent) &&
        siblings.some((s) => s === `${parent}.tsx` || s === `${parent}.ts`)
      ) {
        found.push(`${rel}: barrel in component directory ${parent}/`);
      } else if (!entries.has(rel) && isReexportOnly(readFileSync(full, "utf8"))) {
        found.push(`${rel}: re-export-only index that no package.json exports names`);
      }
    }
  };
  for (const d of dirs) {
    if (existsSync(join(root, d))) {
      walk(join(root, d));
    }
  }
  return found.sort();
}

const temps: Array<string> = [];
afterAll(() => {
  for (const dir of temps) {
    rmSync(dir, { recursive: true, force: true });
  }
});
function fixtureTree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "no-barrels-"));
  temps.push(root);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  }
  return root;
}

describe("no barrels (AGENTS.md section 1)", () => {
  test("the UI source trees hold no barrel", () => {
    expect(findBarrels(repoRoot)).toEqual([]);
  });

  test("the scan reaches every UI tree, mobile included", () => {
    expect(BARREL_SCAN_DIRS).toEqual([
      "packages/ui/src",
      "apps/web/app",
      "apps/marketing/src",
      "apps/mobile/src",
    ]);
    for (const d of BARREL_SCAN_DIRS) {
      expect(existsSync(join(repoRoot, d))).toBe(true);
    }
  });

  test("fails on a component barrel in each tree, whatever it holds", () => {
    const root = fixtureTree({
      "packages/ui/src/primitives/Chip/Chip.tsx": "export const Chip = 1;",
      "packages/ui/src/primitives/Chip/index.ts": 'export * from "./Chip";',
      "apps/web/app/features/x/components/Row/Row.tsx": "export const Row = 1;",
      "apps/web/app/features/x/components/Row/index.tsx": "export const extra = 2;",
      "apps/marketing/src/pages/HomePage/HomePage.tsx": "export const HomePage = 1;",
      "apps/marketing/src/pages/HomePage/index.ts": 'export { HomePage } from "./HomePage";',
      "apps/mobile/src/components/Card/Card.tsx": "export const Card = 1;",
      "apps/mobile/src/components/Card/index.ts": 'export type { CardProps } from "./Card";',
    });
    expect(findBarrels(root)).toEqual([
      "apps/marketing/src/pages/HomePage/index.ts: barrel in component directory HomePage/",
      "apps/mobile/src/components/Card/index.ts: barrel in component directory Card/",
      "apps/web/app/features/x/components/Row/index.tsx: barrel in component directory Row/",
      "packages/ui/src/primitives/Chip/index.ts: barrel in component directory Chip/",
    ]);
  });

  test("fails on a re-export-only index outside a component directory, unless an export names it", () => {
    const root = fixtureTree({
      "packages/ui/package.json": JSON.stringify({
        exports: { ".": "./src/index.tsx", "./kit": { default: "./src/kit/index.ts" } },
      }),
      "packages/ui/src/index.tsx": 'export * from "./hooks/useA";',
      "packages/ui/src/kit/index.ts": 'export * from "./a";',
      "packages/ui/src/hooks/index.ts":
        '// helpers\nexport * from "./useA";\nexport type { B } from "./useB";',
      "apps/web/app/utils/index.ts": "export const real = () => 1;",
    });
    expect(findBarrels(root)).toEqual([
      "packages/ui/src/hooks/index.ts: re-export-only index that no package.json exports names",
    ]);
  });

  test("isReexportOnly tells re-exports from code", () => {
    expect(isReexportOnly('export * from "./A";\nexport * as b from "./B";')).toBe(true);
    expect(isReexportOnly("export {\n  a,\n  type B,\n} from './A';")).toBe(true);
    expect(isReexportOnly('export * from "./A";\nexport const c = 1;')).toBe(false);
    expect(isReexportOnly('import { a } from "./A";\nexport { a };')).toBe(false);
    expect(isReexportOnly("")).toBe(false);
  });
});

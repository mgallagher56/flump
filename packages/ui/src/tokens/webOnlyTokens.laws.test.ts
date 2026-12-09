// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { MEDIUM_DEPTH_KEYS, materialGradients, stampShadows } from "@flump/tokens";
import { describe, expect, it } from "vite-plus/test";

/**
 * The web app's own tokens stay off the marketing site (app redesign G11). The shared preset leaves
 * out the medium depth shadows, the stamp shadows and the material gradients (`appLookTheme` in
 * panda.preset.ts), so a packages/ui component that names one must be excluded from the marketing
 * site's Panda config, and the marketing site must never import it. This scans the source: a
 * component's styles files, the marketing site's named imports from `@repo/ui`, and the relative
 * imports they lead to.
 */

const REPO = path.resolve(__dirname, "../../../..");
const UI_SRC = path.join(REPO, "packages/ui/src");
const MARKETING_SRC = path.join(REPO, "apps/marketing/src");
const MARKETING_CONFIG = path.join(REPO, "apps/marketing/panda.config.ts");

/** A regular expression match's capture group, which the pattern always fills. */
function group(match: RegExpMatchArray, index: number): string {
  const value = match[index];
  if (value === undefined) {
    throw new Error(`expected capture group ${index}`);
  }
  return value;
}

const WEB_ONLY_SHADOWS = new Set<string>([...MEDIUM_DEPTH_KEYS, ...Object.keys(stampShadows)]);
const WEB_ONLY_GRADIENTS = new Set<string>(Object.keys(materialGradients));

function sourceFiles(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "styled-system", "tokens", "testing"].includes(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.tsx?$/.test(entry.name) && !/\.(test|stories)\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const withoutComments = (src: string) =>
  src.replaceAll(/\/\*[\s\S]*?\*\//g, "").replaceAll(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** The web-only tokens a source names in its styles: `boxShadow: "depth"`, `token(gradients.sheen)`. */
function webOnlyTokensIn(src: string): Array<string> {
  const code = withoutComments(src);
  const found = new Set<string>();
  for (const m of code.matchAll(
    /\b(?:boxShadow|shadow|textShadow)\s*:\s*["'](?:shadows\.)?(\w+)["']/g,
  )) {
    if (WEB_ONLY_SHADOWS.has(group(m, 1))) {
      found.add(`shadows.${group(m, 1)}`);
    }
  }
  for (const m of code.matchAll(/(?:token\(|\{|["'])(shadows|gradients)\.(\w+)/g)) {
    const set = group(m, 1) === "shadows" ? WEB_ONLY_SHADOWS : WEB_ONLY_GRADIENTS;
    if (set.has(group(m, 2))) {
      found.add(`${group(m, 1)}.${group(m, 2)}`);
    }
  }
  return [...found].sort();
}

/** A packages/ui file's component directory, e.g. `patterns/Tabs`, relative to src. */
const componentDir = (file: string) =>
  path.relative(UI_SRC, file).split(path.sep).slice(0, 2).join("/");

/** The marketing config's exclude globs, braces expanded, as directories relative to packages/ui/src. */
function excludedDirs(config: string): Array<string> {
  const block = /exclude:\s*\[([\s\S]*?)\]/.exec(config)?.[1] ?? "";
  const out: Array<string> = [];
  for (const globMatch of block.matchAll(/"([^"]+)"/g)) {
    const rel = group(globMatch, 1)
      .replace(/^\.\.\/\.\.\/packages\/ui\/src\//, "")
      .replace(/\/\*\*$/, "");
    const brace = /^(.*)\{([^}]+)\}(.*)$/.exec(rel);
    if (brace) {
      out.push(
        ...group(brace, 2)
          .split(",")
          .map((name) => `${group(brace, 1)}${name.trim()}${group(brace, 3)}`),
      );
    } else {
      out.push(rel);
    }
  }
  return out;
}

/** Each name a packages/ui file declares and exports itself (not `export ... from`). */
function declaredExports(src: string): Array<string> {
  const names = [
    ...src.matchAll(/export\s+(?:declare\s+)?(?:const|let|function\*?|class|enum)\s+(\w+)/g),
  ].map((m) => group(m, 1));
  for (const m of src.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)) {
    for (const part of group(m, 1).split(",")) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop();
      if (name) {
        names.push(name);
      }
    }
  }
  return names;
}

function resolveRelative(from: string, spec: string): string | undefined {
  const base = path.resolve(path.dirname(from), spec.replace(/\.js$/, ""));
  for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

/** The packages/ui files the marketing site's runtime imports reach, following relative imports. */
function reachableFromMarketing(): Set<string> {
  const byName = new Map<string, Array<string>>();
  for (const file of sourceFiles(UI_SRC)) {
    for (const name of declaredExports(fs.readFileSync(file, "utf8"))) {
      byName.set(name, [...(byName.get(name) ?? []), file]);
    }
  }
  const queue: Array<string> = [];
  const marketingFiles = sourceFiles(MARKETING_SRC);
  for (const file of marketingFiles) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(
      /import\s+(?!type\b)\{([^}]*)\}\s*from\s*"@repo\/ui(?!\/styled-system)[^"]*"/g,
    )) {
      for (const part of group(m, 1).split(",")) {
        const item = part.trim();
        if (!item || item.startsWith("type ")) {
          continue;
        }
        queue.push(...(byName.get(item.split(/\s+as\s+/)[0] ?? item) ?? []));
      }
    }
  }
  const seen = new Set<string>();
  while (queue.length > 0) {
    const file = queue.pop();
    if (file === undefined) {
      break;
    }
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(
      /(?:import|export)\s+(?!type\b)[^;]*?from\s*["'](\.{1,2}\/[^"']+)["']/g,
    )) {
      const next = resolveRelative(file, group(m, 1));
      if (next?.startsWith(UI_SRC)) {
        queue.push(next);
      }
    }
  }
  return seen;
}

describe("web-only tokens stay off the marketing site (G11)", () => {
  const namers = sourceFiles(UI_SRC)
    .map((file) => ({ file, tokens: webOnlyTokensIn(fs.readFileSync(file, "utf8")) }))
    .filter(({ tokens }) => tokens.length > 0);

  it("finds the web-only token names in a style", () => {
    expect(webOnlyTokensIn('boxShadow: "depth", bg: "surface.card"')).toEqual(["shadows.depth"]);
    expect(webOnlyTokensIn('backgroundImage: "token(gradients.tabCurrent)"')).toEqual([
      "gradients.tabCurrent",
    ]);
    expect(webOnlyTokensIn('boxShadow: "card" // not shadows.depth')).toEqual([]);
    expect(namers.length).toBeGreaterThan(0);
  });

  it("excludes every component that names one from the marketing site's Panda config", () => {
    const excluded = excludedDirs(fs.readFileSync(MARKETING_CONFIG, "utf8"));
    const missing = namers
      .filter(({ file }) => !excluded.includes(componentDir(file)))
      .map(({ file, tokens }) => `${componentDir(file)}: ${tokens.join(", ")}`);
    expect(missing, "Add these to the exclude list in apps/marketing/panda.config.ts").toEqual([]);
  });

  it("never reaches one from the marketing site's imports", () => {
    const reachable = reachableFromMarketing();
    expect(reachable.size).toBeGreaterThan(0);
    const reached = namers
      .filter(({ file }) => reachable.has(file))
      .map(({ file, tokens }) => `${path.relative(UI_SRC, file)}: ${tokens.join(", ")}`);
    expect(reached, "The marketing site imports a component that names a web-only token").toEqual(
      [],
    );
  });
});

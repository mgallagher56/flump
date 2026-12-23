// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

/**
 * Guard: the shell loads no finance engine.
 *
 * Every route's first load carries the shell: `entry.client.tsx`, `root.tsx` and every module they
 * reach. When anything in that graph imported the package root of `@flump/finance-engine`, the
 * bundler kept the whole engine in the shared first load (about 100 KB gzipped, the tax vector
 * catalogue included), because the engine's modules are not side-effect free to it. The shell may
 * use a narrow engine entry (`@flump/finance-engine/onboarding-seed` and the like) that reaches no
 * vector catalogue and no sign-off check.
 *
 * The walk follows static value imports and re-exports (`import type` and `export type` are
 * erased), `~/` paths, and the source entries of workspace packages. A named import from a package
 * barrel (`import { PageBody } from "@repo/ui"`) follows only the files that define those names,
 * as the bundler does, so the rest of the barrel does not count. Server-only files
 * (`*.server.ts`) never reach the client and are skipped. Lazy `import()` is not a first load and
 * is not followed.
 */

const APP = resolve(__dirname);
const REPO = resolve(APP, "../../..");
const ENGINE = join(REPO, "packages/finance-engine");
const SHELL_ENTRIES = [join(APP, "entry.client.tsx"), join(APP, "root.tsx")];

interface PackageJson {
  name?: string;
  exports?: Record<string, string | Record<string, string>>;
  main?: string;
  sideEffects?: boolean | Array<string>;
}

/** Every workspace package, by name: its folder and package.json. */
const WORKSPACE = new Map<string, { root: string; pkg: PackageJson }>();
for (const dir of readdirSync(join(REPO, "packages"))) {
  const file = join(REPO, "packages", dir, "package.json");
  if (!existsSync(file)) {
    continue;
  }
  const pkg: PackageJson = JSON.parse(readFileSync(file, "utf8"));
  if (pkg.name) {
    WORKSPACE.set(pkg.name, { root: join(REPO, "packages", dir), pkg });
  }
}

const workspaceName = (specifier: string): string | undefined =>
  [...WORKSPACE.keys()].find((n) => specifier === n || specifier.startsWith(`${n}/`));

/**
 * The bundler drops a barrel's unused re-exports only for a package that declares itself side
 * effect free (`sideEffects: false`, or a list such as `@repo/ui`'s CSS files). Any other package's
 * barrel is kept whole, so the walk follows all of it.
 */
function isSideEffectFree(specifier: string): boolean {
  const name = workspaceName(specifier);
  const sideEffects = name ? WORKSPACE.get(name)?.pkg.sideEffects : undefined;
  return sideEffects === false || Array.isArray(sideEffects);
}

const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function resolveFile(base: string): string | null {
  const stem = base.replace(/\.js$/, "");
  for (const ext of EXTENSIONS) {
    const candidate = stem + ext;
    if (existsSync(candidate) && statSync(candidate).isFile() && /\.tsx?$/.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

const NOT_EXPORTED = Symbol("not exported");

/**
 * A workspace specifier's source file, from the package's `exports` (`module` or `default`, with
 * built output mapped back to its source). Null for an export that is not TypeScript (CSS, Panda's
 * generated `styled-system`), and NOT_EXPORTED when the package has no such export.
 */
function resolveWorkspace(specifier: string): string | null | typeof NOT_EXPORTED {
  const name = workspaceName(specifier);
  if (!name) {
    return NOT_EXPORTED;
  }
  const { root, pkg } = WORKSPACE.get(name);
  const subpath = `.${specifier.slice(name.length)}`;
  const wildcard = Object.keys(pkg.exports ?? {}).find(
    (key) => key.endsWith("/*") && subpath.startsWith(key.slice(0, -1)),
  );
  let target = pkg.exports?.[subpath] ?? (subpath === "." ? pkg.main : undefined);
  if (!target && wildcard) {
    const pattern = pkg.exports?.[wildcard];
    const rest = subpath.slice(wildcard.length - 1);
    // A pattern may be one path or a path for each condition (`@flump/copy` has the second).
    target =
      typeof pattern === "object"
        ? Object.fromEntries(
            Object.entries(pattern).map(([condition, to]) => [condition, to.replaceAll("*", rest)]),
          )
        : pattern?.replaceAll("*", rest);
  }
  if (!target) {
    return NOT_EXPORTED;
  }
  const path =
    typeof target === "string" ? target : (target.module ?? target.default ?? target.import);
  if (!path) {
    return NOT_EXPORTED;
  }
  // Some packages point their conditions at the built output; walk the source it is built from.
  const file =
    resolveFile(join(root, path.replace(/^\.\/dist\//, "./src/"))) ?? resolveFile(join(root, path));
  // A pattern matches any name, so a mistyped one shows only as a TypeScript path with no file.
  return file ?? (path.endsWith(".ts") || path.endsWith(".tsx") ? NOT_EXPORTED : null);
}

function resolveSpecifier(from: string, specifier: string): string | null {
  if (specifier.startsWith(".")) {
    return resolveFile(resolve(dirname(from), specifier));
  }
  if (specifier.startsWith("~/")) {
    return resolveFile(join(APP, specifier.slice(2)));
  }
  const target = resolveWorkspace(specifier);
  return target === NOT_EXPORTED ? null : target;
}

/** Workspace specifiers the walk met but could not resolve: each would be a blind spot. */
const unresolved: Array<string> = [];

interface Edge {
  specifier: string;
  /** The names imported, or null for the whole module (`import *`, a side effect, a relative file). */
  names: Array<string> | null;
}

const VALUE_IMPORT =
  /^\s*(import|export)\s+(?!type\b)([^;]*?)\s*from\s*["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gms;

/** The value imports and re-exports of a source file. */
function edges(source: string): Array<Edge> {
  const found: Array<Edge> = [];
  for (const m of source.matchAll(VALUE_IMPORT)) {
    if (m[4]) {
      found.push({ specifier: m[4], names: null });
      continue;
    }
    const clause = m[2];
    const specifier = m[3];
    const braces = /\{([^}]*)\}/.exec(clause);
    const outsideBraces = clause
      .replace(/\{[^}]*\}/, "")
      .replaceAll(",", " ")
      .trim();
    if (!braces || outsideBraces) {
      found.push({ specifier, names: null });
      continue;
    }
    const parts = braces[1]
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const names = parts
      .filter((part) => !part.startsWith("type "))
      .map((part) => part.split(/\s+as\s+/)[0].trim());
    // `import {} from "x"` still runs x; a clause of only `type` names is erased.
    if (names.length > 0) {
      found.push({ specifier, names });
    } else if (parts.length === 0) {
      found.push({ specifier, names: null });
    }
  }
  return found;
}

const read = (file: string): string => readFileSync(file, "utf8");

/** The file that defines `name` for a module, following `export { … } from` and `export *`. */
function definingFile(file: string, name: string, seen = new Set<string>()): string | null {
  if (seen.has(file)) {
    return null;
  }
  seen.add(file);
  const source = read(file);
  const local = new RegExp(
    String.raw`^\s*export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|enum|interface|type|abstract\s+class)\s+${name}\b`,
    "m",
  );
  if (
    local.test(source) ||
    new RegExp(String.raw`^\s*export\s*\{[^}]*\b${name}\b[^}]*\}\s*;`, "m").test(source)
  ) {
    return file;
  }
  for (const m of source.matchAll(
    /^\s*export\s+(?!type\b)\{([^}]*)\}\s*from\s*["']([^"']+)["']/gm,
  )) {
    for (const part of m[1].split(",")) {
      const [original, alias] = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/);
      if ((alias ?? original)?.trim() === name) {
        const next = resolveSpecifier(file, m[2]);
        return next ? (definingFile(next, original.trim(), seen) ?? next) : null;
      }
    }
  }
  for (const m of source.matchAll(/^\s*export\s+\*\s+from\s*["']([^"']+)["']/gm)) {
    const next = resolveSpecifier(file, m[1]);
    const hit = next ? definingFile(next, name, seen) : null;
    if (hit) {
      return hit;
    }
  }
  return null;
}

interface Import {
  importer: string;
  specifier: string;
  names: Array<string> | null;
}

/** What a walk of the shell finds. */
interface ShellWalk {
  engineImports: Array<Import>;
  files: Set<string>;
}

/** Every engine import the shell graph makes, and every file it walks. */
function walkShell(): ShellWalk {
  const files = new Set<string>();
  const engineImports: Array<Import> = [];
  const queue = [...SHELL_ENTRIES];
  while (queue.length > 0) {
    const file = queue.pop();
    if (files.has(file)) {
      continue;
    }
    files.add(file);
    for (const edge of edges(read(file))) {
      if (
        edge.specifier === "@flump/finance-engine" ||
        edge.specifier.startsWith("@flump/finance-engine/")
      ) {
        engineImports.push({ importer: relative(REPO, file), ...edge });
        continue;
      }
      const isWorkspace = /^@(?:flump|repo)\//.test(edge.specifier);
      if (isWorkspace && resolveWorkspace(edge.specifier) === NOT_EXPORTED) {
        unresolved.push(`${relative(REPO, file)}: ${edge.specifier}`);
        continue;
      }
      const target = resolveSpecifier(file, edge.specifier);
      if (!target || /\.server\.tsx?$/.test(target)) {
        continue;
      }
      if (isWorkspace && edge.names && isSideEffectFree(edge.specifier)) {
        for (const name of edge.names) {
          queue.push(definingFile(target, name) ?? target);
        }
      } else {
        queue.push(target);
      }
    }
  }
  return { engineImports, files };
}

/** Every engine source file a file reaches through value imports and re-exports. */
function engineReach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  for (const edge of edges(read(file))) {
    if (!edge.specifier.startsWith(".")) {
      continue;
    }
    const next = resolveFile(resolve(dirname(file), edge.specifier));
    if (next) {
      engineReach(next, seen);
    }
  }
  return seen;
}

describe("the shell and the finance engine", () => {
  const { engineImports, files } = walkShell();

  it("walks the shell, its error boundary and the ui barrel's page wrapper", () => {
    const walked = [...files].map((f) => relative(REPO, f));
    expect(walked).toContain("apps/web/app/root.tsx");
    expect(walked).toContain(
      "apps/web/app/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary.tsx",
    );
    expect(walked).toContain("packages/ui/src/templates/PageTemplates/PageTemplates.pageBody.tsx");
    expect(walked).toContain("apps/web/app/utils/userStorage.ts");
  });

  it("resolves every workspace import it meets", () => {
    expect(unresolved).toEqual([]);
  });

  it("never imports the engine's package root", () => {
    const rootImports = engineImports.filter((i) => i.specifier === "@flump/finance-engine");
    expect(rootImports.map((i) => `${i.importer}: ${i.names?.join(", ") ?? "*"}`)).toEqual([]);
  });

  it("uses only engine entries that reach no vector catalogue or sign-off check", () => {
    expect(engineImports.length).toBeGreaterThan(0);
    for (const { specifier } of engineImports) {
      const entry = resolveWorkspace(specifier);
      if (typeof entry !== "string") {
        throw new TypeError(`${specifier} does not resolve to an engine source file`);
      }
      const reached = [...engineReach(entry)].map((f) => relative(ENGINE, f));
      expect(
        reached.filter((f) => f.includes("test-vectors")),
        specifier,
      ).toEqual([]);
      expect(
        reached.filter((f) => f.endsWith("tax-year-verification.ts")),
        specifier,
      ).toEqual([]);
      expect(reached, specifier).not.toContain("src/index.ts");
    }
  });
});

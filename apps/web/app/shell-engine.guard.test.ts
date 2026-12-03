// @vitest-environment node
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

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

/** Workspace packages the walk resolves to their source, by package name. */
const WORKSPACE: Record<string, string> = {
  "@repo/ui": join(REPO, "packages/ui"),
  "@flump/api-contract": join(REPO, "packages/api-contract"),
  "@flump/api-client": join(REPO, "packages/api-client"),
  "@flump/format": join(REPO, "packages/format"),
  "@flump/tokens": join(REPO, "packages/tokens"),
  "@flump/business-details": join(REPO, "packages/business-details"),
  "@flump/observability": join(REPO, "packages/observability"),
  "@flump/finance-engine": ENGINE,
};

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

/** A workspace specifier's source file, from the package's `exports` (`default` is the source). */
function resolveWorkspace(specifier: string): string | null {
  const name = Object.keys(WORKSPACE).find((n) => specifier === n || specifier.startsWith(`${n}/`));
  if (!name) return null;
  const root = WORKSPACE[name] as string;
  const subpath = `.${specifier.slice(name.length)}`;
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    exports?: Record<string, string | Record<string, string>>;
    main?: string;
  };
  const target = pkg.exports?.[subpath] ?? (subpath === "." ? pkg.main : undefined);
  if (!target) return null;
  const path =
    typeof target === "string" ? target : (target.module ?? target.default ?? target.import);
  if (!path) return null;
  // Some packages point their conditions at the built output; walk the source it is built from.
  return (
    resolveFile(join(root, path.replace(/^\.\/dist\//, "./src/"))) ?? resolveFile(join(root, path))
  );
}

function resolveSpecifier(from: string, specifier: string): string | null {
  if (specifier.startsWith(".")) return resolveFile(resolve(dirname(from), specifier));
  if (specifier.startsWith("~/")) return resolveFile(join(APP, specifier.slice(2)));
  return resolveWorkspace(specifier);
}

interface Edge {
  specifier: string;
  /** The names imported, or null for the whole module (`import *`, a side effect, a relative file). */
  names: string[] | null;
}

const VALUE_IMPORT =
  /^\s*(import|export)\s+(?!type\b)([^;]*?)\s*from\s*["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gms;

/** The value imports and re-exports of a source file. */
function edges(source: string): Edge[] {
  const found: Edge[] = [];
  for (const m of source.matchAll(VALUE_IMPORT)) {
    if (m[4]) {
      found.push({ specifier: m[4], names: null });
      continue;
    }
    const clause = m[2] as string;
    const specifier = m[3] as string;
    const braces = /\{([^}]*)\}/.exec(clause);
    const outsideBraces = clause
      .replace(/\{[^}]*\}/, "")
      .replace(/,/g, " ")
      .trim();
    if (!braces || outsideBraces) {
      found.push({ specifier, names: null });
      continue;
    }
    const names = (braces[1] as string)
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part && !part.startsWith("type "))
      .map((part) => (part.split(/\s+as\s+/)[0] as string).trim());
    if (names.length > 0) found.push({ specifier, names });
  }
  return found;
}

const read = (file: string): string => readFileSync(file, "utf8");

/** The file that defines `name` for a module, following `export { … } from` and `export *`. */
function definingFile(file: string, name: string, seen = new Set<string>()): string | null {
  if (seen.has(file)) return null;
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
    for (const part of (m[1] as string).split(",")) {
      const [original, alias] = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/);
      if ((alias ?? original)?.trim() === name) {
        const next = resolveSpecifier(file, m[2] as string);
        return next ? (definingFile(next, (original as string).trim(), seen) ?? next) : null;
      }
    }
  }
  for (const m of source.matchAll(/^\s*export\s+\*\s+from\s*["']([^"']+)["']/gm)) {
    const next = resolveSpecifier(file, m[1] as string);
    const hit = next ? definingFile(next, name, seen) : null;
    if (hit) return hit;
  }
  return null;
}

interface Import {
  importer: string;
  specifier: string;
  names: string[] | null;
}

/** Every engine import the shell graph makes, and every file it walks. */
function walkShell(): { engineImports: Import[]; files: Set<string> } {
  const files = new Set<string>();
  const engineImports: Import[] = [];
  const queue = [...SHELL_ENTRIES];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (files.has(file)) continue;
    files.add(file);
    for (const edge of edges(read(file))) {
      if (
        edge.specifier === "@flump/finance-engine" ||
        edge.specifier.startsWith("@flump/finance-engine/")
      ) {
        engineImports.push({ importer: relative(REPO, file), ...edge });
        continue;
      }
      const target = resolveSpecifier(file, edge.specifier);
      if (!target || /\.server\.tsx?$/.test(target)) continue;
      const isWorkspaceBarrel = !edge.specifier.startsWith(".") && !edge.specifier.startsWith("~/");
      if (isWorkspaceBarrel && edge.names) {
        for (const name of edge.names) queue.push(definingFile(target, name) ?? target);
      } else {
        queue.push(target);
      }
    }
  }
  return { engineImports, files };
}

/** Every engine source file a file reaches through value imports and re-exports. */
function engineReach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const edge of edges(read(file))) {
    if (!edge.specifier.startsWith(".")) continue;
    const next = resolveFile(resolve(dirname(file), edge.specifier));
    if (next) engineReach(next, seen);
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
    expect(walked).toContain("packages/ui/src/templates/PageTemplates/PageBody.tsx");
    expect(walked).toContain("apps/web/app/utils/userStorage.ts");
  });

  it("never imports the engine's package root", () => {
    const rootImports = engineImports.filter((i) => i.specifier === "@flump/finance-engine");
    expect(rootImports.map((i) => `${i.importer}: ${i.names?.join(", ") ?? "*"}`)).toEqual([]);
  });

  it("uses only engine entries that reach no vector catalogue or sign-off check", () => {
    expect(engineImports.length).toBeGreaterThan(0);
    for (const { specifier } of engineImports) {
      const entry = resolveWorkspace(specifier);
      expect(entry, `${specifier} resolves to an engine source file`).not.toBeNull();
      const reached = [...engineReach(entry as string)].map((f) => relative(ENGINE, f));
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

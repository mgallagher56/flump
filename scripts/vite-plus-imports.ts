// The Vite+ import rewrite (Vite+ migration, 3 Dec 2026). Vite+ bundles Vite and Vitest, and its
// lint rule `vite-plus/prefer-vite-plus-imports` wants every Vitest import to come from
// `vite-plus/test`. This rewrites the specifiers the way `vp migrate` does, so an open branch can
// re-run it after rebasing onto the migration: `bun run migrate:vite-plus-imports`. It is
// idempotent and touches only tracked source files. `declare module "vitest"` blocks are left
// alone, as `vp migrate` leaves them.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { repoRoot, trackedFiles } from "./lib/scan";

/** Old specifier to Vite+ specifier, everywhere. */
const SPECIFIERS: Record<string, string> = {
  vitest: "vite-plus/test",
  "vitest/globals": "vite-plus/test/globals",
  "vitest/browser": "vite-plus/test/browser",
  "@vitest/browser/context": "vite-plus/test/browser/context",
  "@vitest/browser-playwright": "vite-plus/test/browser-playwright",
  "vite/client": "vite-plus/client",
};

/** Extra rewrites only in config entry files, where `vite-plus` owns `defineConfig`. */
const CONFIG_SPECIFIERS: Record<string, string> = {
  vite: "vite-plus",
  "vitest/config": "vite-plus",
};

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;
/** Its own test holds the old specifiers as fixtures. */
const SKIP = new Set(["scripts/vite-plus-imports.test.ts"]);
const CONFIG_FILE = /^(?:vite|vitest)(?:\.[\w-]+)*\.config\.[cm]?[jt]s$/;

function escape(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\/]/g, String.raw`\$&`);
}

function patternsFor(specifier: string): Array<RegExp> {
  const s = escape(specifier);
  return [
    // import x from "…", export { x } from "…", import type { x } from "…"
    new RegExp(String.raw`(\bfrom\s*)(["'])${s}\2`, "g"),
    // import "…" (side effect)
    new RegExp(String.raw`(\bimport\s+)(["'])${s}\2`, "g"),
    // import("…"), vi.mock("…"), vi.importActual("…"), require("…")
    new RegExp(
      String.raw`(\b(?:import|require|vi\.(?:mock|doMock|importActual|unmock))\s*\(\s*)(["'])${s}\2`,
      "g",
    ),
    // triple-slash reference directives naming types
    new RegExp(String.raw`(\/\/\/\s*<reference\s+types=)(["'])${s}\2`, "g"),
  ];
}

/** The source with its Vitest and Vite specifiers moved to Vite+. */
export function rewriteImports(source: string, fileName: string): string {
  const map = CONFIG_FILE.test(fileName) ? { ...SPECIFIERS, ...CONFIG_SPECIFIERS } : SPECIFIERS;
  let out = source;
  for (const [from, to] of Object.entries(map)) {
    for (const pattern of patternsFor(from)) {
      out = out.replace(
        pattern,
        (_match, lead: string, quote: string) => `${lead}${quote}${to}${quote}`,
      );
    }
  }
  return out;
}

if (import.meta.main) {
  let changed = 0;
  for (const rel of trackedFiles(repoRoot)) {
    if (!SOURCE_FILE.test(rel) || SKIP.has(rel) || rel.includes("node_modules/")) {
      continue;
    }
    const path = join(repoRoot, rel);
    const before = readFileSync(path, "utf8");
    const after = rewriteImports(before, basename(rel));
    if (after !== before) {
      writeFileSync(path, after);
      changed += 1;
    }
  }
  console.log(`vite-plus-imports: rewrote ${changed} file(s)`);
}

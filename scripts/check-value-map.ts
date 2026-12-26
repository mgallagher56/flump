import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
/**
 * One home per value (system audit November 2026, slice 1, owner decision 11).
 *
 * Fails when docs/system/value-map.yaml stops being true:
 * - a column of a table that holds user data is not tied to a fact or marked as no fact
 *   (unmapped-column), or the tie names a fact the map does not have;
 * - a browser storage or cookie key in the code is not listed in the map (unmapped-storage-key),
 *   or a listed key is no longer in the code (dead-storage-key);
 * - an entry points at a file, function, table or column that no longer exists (dead-path,
 *   dead-symbol, dead-column);
 * - an entry is malformed (unknown verdict or status, duplicate id, missing field), a fact has no
 *   source of truth, or a shared figure is not computed by one engine function.
 *
 * The views in docs/system/generated are made on demand and never committed, so none can be stale.
 *
 * Problems known on the day the check was added are in scripts/value-map-baseline.json, each with
 * the audit finding that explains it. The baseline can only shrink: --write-baseline drops entries
 * that are fixed and never adds one.
 *
 * It also prints, as warnings that never fail the run, arithmetic in web, backend and AI tool code
 * that may be a second formula for a shared figure. Warnings in files the baseline lists (with
 * their finding) are summarised; new ones are printed with file and line.
 *
 *   bun scripts/check-value-map.ts                  run the check
 *   bun scripts/check-value-map.ts --verbose        also print every known warning
 *   bun scripts/check-value-map.ts --write-baseline drop fixed entries and lower warning counts
 *
 * How to read and fix each message: docs/system/README.md.
 */
import { COOKIES, STORAGE_KEYS } from "../packages/product/src/index";
import { MOBILE_SCAN_DIRS } from "./lib/scan";
import { parseValueMap, validateMap } from "./lib/value-map";
import type { RepoView } from "./lib/value-map";
import {
  checkCoverage,
  compareProblems,
  compareWarnings,
  findingIdsIn,
  lowerBaseline,
  validateBaseline,
} from "./lib/value-map-check";
import type { Baseline } from "./lib/value-map-check";
import {
  findSecondFormulas,
  findStorageKeys,
  inlineSettingsNames,
  readEntities,
  readRegistry,
  stringConstants,
} from "./lib/value-map-sources";
import type {
  EntityInfo,
  FoundKey,
  SecondFormulaHit,
  SharedConstant,
} from "./lib/value-map-sources";

const repoRoot = resolve(import.meta.dir, "..");
const MAP = "docs/system/value-map.yaml";
const ENTITIES = "apps/backend/src/entities";
/** Each feature describes its own tables: any `table({ entity, ... })` call under here is read. */
const TABLE_ENTRIES = "apps/backend/src";
/** Where those files' common reasons (`OWNER`, `ROW_ID`) are written. */
const REASONS = "apps/backend/src/user-data/user-data.ts";
const FINDINGS = "docs/audit/system-2026-11/FINDINGS.md";
const baselinePath = resolve(import.meta.dir, "value-map-baseline.json");

/**
 * Where browser storage keys are written: the web app, the shared UI, the marketing site, the
 * engine's storage driver, the product's settings, and the mobile app's sign-in (its one secure store key, E12 S2a), its
 * other secure store keys (S9) and its offline cache (S7).
 */
const STORAGE_ROOTS = [
  "apps/web/app",
  "packages/ui/src",
  "apps/marketing/src",
  "packages/finance-engine/src",
  // The advert cookie, which the website writes and the web app's server reads.
  "packages/product/src",
  "apps/mobile/src/auth",
  // The other secure store keys (E12 S9): their names live here, and src/auth reads them.
  "apps/mobile/src/device",
  // The offline cache's sealed store (E12 S7) writes its key from src/data.
  "apps/mobile/src/data",
  // The home screen widgets' choices (F4) are saved from src/widgets.
  "apps/mobile/src/widgets",
];
/** Where a second formula would be: web pages, backend services and the AI tools. */
const FORMULA_ROOTS = ["apps/web/app", "apps/backend/src", "packages/mcp/src", ...MOBILE_SCAN_DIRS];
const SKIP_DIR = new Set([
  "node_modules",
  "dist",
  "build",
  "styled-system",
  "__fixtures__",
  "__tests__",
  "migrations",
  "test",
  "evals",
]);
const SKIP_FILE = /\.(test|spec|stories|vectors|fixtures|d)\.tsx?$/;

function* sourceFiles(dir: string): Generator<string> {
  let entries: Array<string>;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (!SKIP_DIR.has(entry)) {
        yield* sourceFiles(path);
      }
    } else if (/\.tsx?$/.test(entry) && !SKIP_FILE.test(entry)) {
      yield path;
    }
  }
}
const rel = (path: string) => relative(repoRoot, path).split("\\").join("/");
const read = (path: string) => readFileSync(resolve(repoRoot, path), "utf8");

// --- Read the map and the code -----------------------------------------------------------------

const map = parseValueMap(read(MAP));

const entities: Array<EntityInfo> = [];
for (const path of sourceFiles(resolve(repoRoot, ENTITIES))) {
  entities.push(...readEntities(rel(path), readFileSync(path, "utf8")));
}
const tables = new Map(entities.map((e) => [e.table, new Set(e.columns.map((c) => c.column))]));

const repo: RepoView = {
  exists: (path) => existsSync(resolve(repoRoot, path)),
  read: (path) => (existsSync(resolve(repoRoot, path)) ? read(path) : null),
  tables,
};

const readStorageFile = (path: string) =>
  inlineSettingsNames(readFileSync(path, "utf8"), { COOKIES, STORAGE_KEYS });
const storageFiles = STORAGE_ROOTS.flatMap((root) => [...sourceFiles(resolve(repoRoot, root))]);
/** Exported string constants, so a key defined in one file and used in another is followed. */
const sharedConstants = new Map<string, Array<SharedConstant>>();
for (const path of storageFiles) {
  const text = readStorageFile(path);
  if (!/\bexport\s+const\b/.test(text)) {
    continue;
  }
  for (const [name, values] of stringConstants(
    text.replaceAll(/^(?!\s*export\s+const\b).*$/gm, ""),
  )) {
    for (const value of values) {
      sharedConstants.set(name, [...(sharedConstants.get(name) ?? []), { file: rel(path), value }]);
    }
  }
}
const foundKeys: Array<FoundKey> = [];
for (const path of storageFiles) {
  foundKeys.push(...findStorageKeys(rel(path), readStorageFile(path), sharedConstants));
}

const hits: Array<SecondFormulaHit> = [];
for (const root of FORMULA_ROOTS) {
  for (const path of sourceFiles(resolve(repoRoot, root))) {
    hits.push(...findSecondFormulas(rel(path), readFileSync(path, "utf8")));
  }
}

// --- Structural rules --------------------------------------------------------------------------

/** A name in the settings that no file is seen to read could be a key this check cannot follow. */
const unread = [...Object.values(COOKIES), ...Object.values(STORAGE_KEYS)].filter(
  (name) => !foundKeys.some(({ key }) => key === name || key === `${name}*`),
);
if (unread.length > 0) {
  console.error(
    `FAIL packages/product lists ${unread.join(", ")}, but no file reads it as COOKIES.<name> or STORAGE_KEYS.<name>. Remove it, or read it that way so this check can follow it.`,
  );
  process.exit(1);
}

const registry = [...sourceFiles(resolve(repoRoot, TABLE_ENTRIES))].map(rel).flatMap((file) => {
  const text = read(file);
  return /\btable[<(]/.test(text) ? readRegistry(file, text, read(REASONS)) : [];
});
if (registry.length === 0) {
  console.error(
    `FAIL no table({ entity, ... }) entry was found under ${TABLE_ENTRIES}, so no column was checked. Point TABLE_ENTRIES in this script at where the features describe their tables.`,
  );
  process.exit(1);
}

const problems = [
  ...validateMap(map, repo),
  ...checkCoverage({
    map,
    entities,
    registry,
    foundKeys,
  }),
];

// --- Baseline ----------------------------------------------------------------------------------

const baseline: Baseline = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, "utf8"))
  : { problems: {}, secondFormulas: {} };

if (process.argv.includes("--write-baseline")) {
  const next = lowerBaseline(baseline, problems, hits);
  writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(
    `Wrote ${rel(baselinePath)}: ${Object.keys(next.problems).length} known problems, ${Object.keys(next.secondFormulas).length} files with known warnings. Entries are only removed or lowered, never added.`,
  );
  process.exit(0);
}

const baselineErrors = validateBaseline(baseline, findingIdsIn(read(FINDINGS)));
const { failures, stale: staleEntries, known } = compareProblems(problems, baseline);
const warnings = compareWarnings(hits, baseline, map);

// --- Report ------------------------------------------------------------------------------------

const verbose = process.argv.includes("--verbose");
for (const w of warnings.fresh) {
  console.warn(`WARN ${w.file}:${w.line} [second-formula/${w.rule}] ${w.message}`);
}
for (const w of warnings.overBaseline) {
  console.warn(`WARN ${w}`);
}
if (verbose) {
  for (const w of warnings.known) {
    console.warn(`known ${w.file}:${w.line} [${w.rule}] (${w.findings.join(", ")})`);
  }
}
for (const line of warnings.improved) {
  console.log(`IMPROVED ${line} (run: bun scripts/check-value-map.ts --write-baseline)`);
}

for (const e of baselineErrors) {
  console.error(`FAIL baseline: ${e}`);
}
for (const p of failures) {
  console.error(`FAIL [${p.rule}] ${p.message}`);
}
for (const s of staleEntries) {
  console.error(
    `STALE [${s}] is fixed but still in the baseline. Run: bun scripts/check-value-map.ts --write-baseline, and commit scripts/value-map-baseline.json`,
  );
}

const summary = `${map.facts.length} facts, ${map.figures.length} figures, ${map.browser_storage.length} browser keys, ${entities.length} tables; ${known.length} known problems in the baseline; second-formula warnings: ${warnings.fresh.length} new, ${warnings.known.length} known`;
if (failures.length + staleEntries.length + baselineErrors.length > 0) {
  console.error(
    `check-value-map: FAILED (${summary}). How to fix each message: docs/system/README.md`,
  );
  process.exit(1);
}
console.log(`check-value-map: OK (${summary})`);

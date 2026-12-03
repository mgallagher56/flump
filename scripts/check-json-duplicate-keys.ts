/**
 * Duplicate JSON keys guard (Vite+ migration, 3 Dec 2026): fails when any tracked JSON file
 * repeats a key within one object. Biome caught this; Oxlint and Oxfmt do not.
 *
 *   bun scripts/check-json-duplicate-keys.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findDuplicateKeys } from "./lib/json-duplicate-keys";
import { repoRoot, trackedFiles } from "./lib/scan";

const JSON_FILE = /\.(?:json|jsonc)$/;
const problems: Array<string> = [];
let checked = 0;
for (const rel of trackedFiles(repoRoot)) {
  if (!JSON_FILE.test(rel) || rel.includes("node_modules/")) {
    continue;
  }
  checked += 1;
  try {
    for (const { key, line } of findDuplicateKeys(readFileSync(join(repoRoot, rel), "utf8"))) {
      problems.push(`${rel}:${line}: key "${key}" appears twice in one object`);
    }
  } catch (error) {
    problems.push(
      `${rel}: not valid JSON (${error instanceof Error ? error.message : String(error)})`,
    );
  }
}
for (const line of problems) {
  console.error(`FAIL ${line}`);
}
if (problems.length) {
  process.exit(1);
}
console.log(`check-json-duplicate-keys: OK (${checked} JSON files, no repeated keys)`);

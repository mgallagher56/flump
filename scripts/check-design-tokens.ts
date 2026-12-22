import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { readCountBaseline } from "./lib/count-baseline";
import {
  compareToBaseline,
  countNoticeInfoUses,
  countTokenViolations,
  countUnknownSpacingSteps,
} from "./lib/design-tokens";
import { collectFiles, readSource, repoRoot, UI_SCAN_DIRS } from "./lib/scan";

const baselinePath = resolve(import.meta.dir, "design-token-baseline.json");
const counts: Record<string, number> = {};
for (const file of collectFiles(repoRoot, UI_SCAN_DIRS)) {
  const source = readSource(repoRoot, file);
  // Raw colours and primitive scales, status.info inside the notice recipes (E16 4.7), and
  // spacing steps that are not on the scale.
  const n =
    countTokenViolations(source) +
    countNoticeInfoUses(file, source) +
    countUnknownSpacingSteps(source);
  if (n > 0) {
    counts[file] = n;
  }
}

if (process.argv.includes("--write-baseline")) {
  writeFileSync(baselinePath, `${JSON.stringify(counts, null, 2)}\n`);
  console.log(`Wrote ${Object.keys(counts).length} file(s) to ${baselinePath}`);
  process.exit(0);
}

const baseline = readCountBaseline(baselinePath);
const { failures, stale } = compareToBaseline(counts, baseline);
for (const f of failures) {
  console.error(`FAIL ${f}`);
}
for (const s of stale) {
  console.error(`STALE ${s} (run: bun scripts/check-design-tokens.ts --write-baseline)`);
}
if (failures.length || stale.length) {
  process.exit(1);
}
console.log("check-design-tokens: OK");

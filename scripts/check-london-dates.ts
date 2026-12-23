/**
 * Ratchet: a file may not gain local-clock date reads or London formatter copies
 * (scripts/lib/london-dates.ts). Existing ones sit in scripts/london-dates-baseline.json.
 *   bun scripts/check-london-dates.ts                   check against the baseline
 *   bun scripts/check-london-dates.ts --write-baseline  lock in a fall
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { baselineRaises } from "./lib/baseline-vs-main";
import { readCountBaseline } from "./lib/count-baseline";
import { compareToBaseline } from "./lib/design-tokens";
import { countLocalDateReads, LONDON_DATE_HOME } from "./lib/london-dates";
import { collectTrackedFiles, MOBILE_SCAN_DIRS, readSource, repoRoot, SCAN_DIRS } from "./lib/scan";

export const LONDON_DATE_SCAN_DIRS = [
  ...SCAN_DIRS,
  ...MOBILE_SCAN_DIRS,
  "packages/finance-engine/src",
  "packages/format/src",
  "packages/mcp/src",
  "apps/backend/src",
  ".claude/skills/verify-flump",
];

/**
 * `formatDate` shows an instant in the reader's own zone, as its tests say. It was never scanned;
 * the rest of the package is, now that the London clock lives there.
 */
const READS_THE_READERS_ZONE = "packages/format/src/date.ts";

const baselinePath = resolve(import.meta.dir, "london-dates-baseline.json");
const counts: Record<string, number> = {};
// Tracked files only, so an untracked local file cannot change the result.
for (const file of collectTrackedFiles(repoRoot, LONDON_DATE_SCAN_DIRS)) {
  if (file === READS_THE_READERS_ZONE) {
    continue;
  }
  const n = countLocalDateReads(readSource(repoRoot, file), file);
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
// The baseline itself may only shrink: an allowance new or higher than on main fails.
const vsMain = baselineRaises("scripts/london-dates-baseline.json", baseline);
if (vsMain.skipped) {
  console.log(`Baseline comparison with main skipped: ${vsMain.skipped}`);
}
for (const r of vsMain.raises) {
  console.error(
    `scripts/london-dates-baseline.json raises ${r}. Baselines may only shrink; read UK dates with getUkCalendarDate instead (a raise needs the coordinator's sign-off, AGENTS.md section 15).`,
  );
}
for (const f of failures) {
  console.error(
    `FAIL ${f.replace("violation(s)", "local-clock date read(s)")}: read UK dates with getUkCalendarDate from @flump/format (${LONDON_DATE_HOME}), or londonMonth in apps/web/app/utils/londonMonth.ts, never getMonth/getFullYear/getDate, toISOString().slice, toLocaleDateString without timeZone, or a new Europe/London formatter.`,
  );
}
for (const s of stale) {
  console.log(`IMPROVED ${s} (lock it in: bun scripts/check-london-dates.ts --write-baseline)`);
}
if (failures.length || vsMain.raises.length) {
  process.exit(1);
}
console.log("check-london-dates: OK");

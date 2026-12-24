/**
 * Ratchet: a file may not gain a typed "£", "GBP" or "in pounds" (scripts/lib/typed-currency.ts).
 * The ones that stay are UK rules and their screens (tax bands, allowances, Plus prices), and sit
 * in scripts/typed-currency-baseline.json.
 *   bun scripts/check-typed-currency.ts                   check against the baseline
 *   bun scripts/check-typed-currency.ts --write-baseline  lock in a fall
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { baselineRaises } from "./lib/baseline-vs-main";
import { readCountBaseline } from "./lib/count-baseline";
import { compareToBaseline } from "./lib/design-tokens";
import { collectTrackedFiles, MOBILE_SCAN_DIRS, readSource, repoRoot } from "./lib/scan";
import { countTypedCurrency, isSampleFile } from "./lib/typed-currency";

/** The marketing site is not here: it sells to the UK, in pounds. */
const TYPED_CURRENCY_SCAN_DIRS = [
  "packages/ui/src",
  "packages/finance-engine/src",
  "packages/copy/src",
  "packages/example/src",
  "packages/mcp/src",
  "apps/web/app",
  ...MOBILE_SCAN_DIRS,
  "apps/backend/src",
];

const BASELINE = "scripts/typed-currency-baseline.json";
const baselinePath = resolve(repoRoot, BASELINE);
const counts: Record<string, number> = {};
// Tracked files only, so an untracked local file cannot change the result.
for (const file of collectTrackedFiles(repoRoot, TYPED_CURRENCY_SCAN_DIRS)) {
  const n = isSampleFile(file) ? 0 : countTypedCurrency(readSource(repoRoot, file));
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
const vsMain = baselineRaises(BASELINE, baseline);
if (vsMain.skipped) {
  console.log(`Baseline comparison with main skipped: ${vsMain.skipped}`);
}
for (const r of vsMain.raises) {
  console.error(
    `${BASELINE} raises ${r}. Baselines may only shrink (a raise needs the coordinator's sign-off, AGENTS.md section 15).`,
  );
}
for (const f of failures) {
  console.error(
    `FAIL ${f.replace("violation(s)", "typed currency word(s)")}: write amounts in the person's currency with formatCurrency, currencySymbol, currencyWords or moneyFormat from @flump/format, read inside a function or a getter.`,
  );
}
for (const s of stale) {
  console.log(`IMPROVED ${s} (lock it in: bun scripts/check-typed-currency.ts --write-baseline)`);
}
if (failures.length || vsMain.raises.length) {
  process.exit(1);
}
console.log("check-typed-currency: OK");

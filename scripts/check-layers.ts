/**
 * The layer law (AGENTS.md section 21, docs/agents/layers.md). Every folder is base, money or
 * product (scripts/lib/layer-map.ts). Fails when:
 *
 * - a folder that needs a label has none, or a label names a path that is gone;
 * - a file gains an import that points up: base to money or product, or money to product;
 * - a base file gains the product's name, a typed pound, a UK locale, clock or tax office, or a
 *   money file gains the product's name.
 *
 * The ones that were here on 23 December 2026 sit in two baselines, which may only shrink.
 *   bun scripts/check-layers.ts                   check against the baselines
 *   bun scripts/check-layers.ts --list            print every import that points up
 *   bun scripts/check-layers.ts --write-baseline  lock in a fall
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { baselineRaises } from "./lib/baseline-vs-main";
import { readCountBaseline } from "./lib/count-baseline";
import { compareToBaseline } from "./lib/design-tokens";
import {
  countProductWords,
  findCrossings,
  isCovered,
  labelProblems,
  makeLayerOf,
} from "./lib/layers";
import { readSource, repoRoot, trackedFiles } from "./lib/scan";

const files = trackedFiles(repoRoot, ["apps", "packages"]);
const read = (file: string) => readSource(repoRoot, file);
const layerOf = makeLayerOf();
const crossings = findCrossings({ files: new Set(files), read }, layerOf);

const imports: Record<string, number> = {};
for (const { from } of crossings) {
  imports[from] = (imports[from] ?? 0) + 1;
}
const words: Record<string, number> = {};
for (const file of files.filter(isCovered)) {
  const layer = layerOf(file);
  const n = layer ? countProductWords(read(file), layer, file) : 0;
  if (n > 0) {
    words[file] = n;
  }
}

if (process.argv.includes("--list")) {
  for (const c of crossings) {
    console.log(`${c.fromLayer} -> ${c.toLayer}  ${c.from}  imports  ${c.to}`);
  }
  process.exit(0);
}

const CHECKS = [
  {
    baseline: "scripts/layer-imports-baseline.json",
    counts: imports,
    what: "import(s) that point up",
    fix: "remove the new import. Base code may not import money or product code, and money code may not import product code. Pass the value in from the page that uses it, or move the shared part down. Do not add to the baseline: it only shrinks.",
    show: (file: string) =>
      crossings
        .filter(({ from }) => from === file)
        .map(({ fromLayer, toLayer, to }) => `${fromLayer} file imports ${toLayer} file ${to}`),
  },
  {
    baseline: "scripts/layer-words-baseline.json",
    counts: words,
    what: "product or UK word(s)",
    fix: "shared code may not name the product, and base code may not assume pounds, a UK locale, the London clock or HMRC. Take it as a setting or a parameter. Do not add to the baseline: it only shrinks.",
    show: () => [],
  },
];

if (process.argv.includes("--write-baseline")) {
  for (const { baseline, counts } of CHECKS) {
    writeFileSync(resolve(repoRoot, baseline), `${JSON.stringify(counts, null, 2)}\n`);
    console.log(`Wrote ${Object.keys(counts).length} file(s) to ${baseline}`);
  }
  process.exit(0);
}

let failed = false;
for (const problem of labelProblems(files)) {
  failed = true;
  console.error(`FAIL ${problem} (docs/agents/layers.md says how to choose)`);
}
for (const { baseline: path, counts, what, fix, show } of CHECKS) {
  const baseline = readCountBaseline(resolve(repoRoot, path));
  const { failures, stale } = compareToBaseline(counts, baseline);
  const vsMain = baselineRaises(path, baseline);
  if (vsMain.skipped) {
    console.log(`Baseline comparison with main skipped: ${vsMain.skipped}`);
  }
  for (const r of vsMain.raises) {
    console.error(
      `${path} raises ${r}. Baselines may only shrink (a raise needs the coordinator's sign-off, AGENTS.md section 15).`,
    );
  }
  for (const f of failures) {
    console.error(`FAIL ${f.replace("violation(s)", what)}: ${fix}`);
    // The file's name comes first: "path: 2 violation(s), baseline allows 1".
    for (const line of show(f.slice(0, f.indexOf(":")))) {
      console.error(`  ${line}`);
    }
  }
  for (const s of stale) {
    console.log(`IMPROVED ${s} (lock it in: bun scripts/check-layers.ts --write-baseline)`);
  }
  failed ||= failures.length > 0 || vsMain.raises.length > 0;
}
if (failed) {
  process.exit(1);
}
console.log("check-layers: OK");

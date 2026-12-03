/**
 * Lint ratchet (Vite+ migration, 3 Dec 2026): counts the base's ratcheted rules per file and fails
 * when any file differs from the committed baseline. More is a regression; fewer means the baseline
 * is stale. The rules and the counting live in `scripts/lib/lint-ratchet.ts`.
 *
 *   bun scripts/check-lint-ratchet.ts                    check against the baseline
 *   bun scripts/check-lint-ratchet.ts --write-baseline   lower it after fixing findings
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  compareRatchet,
  countRatchet,
  coveredFiles,
  RATCHET_ENV,
  TYPECHECKED_PROJECTS,
  total,
} from "./lib/lint-ratchet";
import type { RatchetCounts } from "./lib/lint-ratchet";

const repoRoot = resolve(import.meta.dir, "..");
const baselinePath = resolve(import.meta.dir, "lint-ratchet-baseline.json");
const tsrs = resolve(repoRoot, "node_modules/.bin/tsrs");

function listProject(project: string): Promise<Array<string>> {
  return new Promise((done, fail) => {
    const child = spawn(tsrs, ["-p", project, "--listFilesOnly"], { cwd: repoRoot });
    let out = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
    });
    child.on("error", fail);
    child.on("close", (code) => {
      if (code !== 0) {
        fail(new Error(`tsrs --listFilesOnly -p ${project} exited ${code}`));
      } else {
        done(coveredFiles(out, dirname(project), repoRoot));
      }
    });
  });
}

/**
 * The type-aware rules read workspace packages through their built types (`"types": "./dist/..."`, at the top or in `exports`).
 * Where `dist` is missing every import from them is `any`, and the no-unsafe rules fire on each, so
 * the count would depend on what happened to be built. Build those packages, and run the typegen
 * tasks, first (Turbo caches both).
 */
function buildTypedPackages(): void {
  const filters = readdirSync(resolve(repoRoot, "packages")).flatMap((dir) => {
    const path = resolve(repoRoot, "packages", dir, "package.json");
    if (!existsSync(path)) {
      return [];
    }
    const text = readFileSync(path, "utf8");
    const { name } = JSON.parse(text) as { name?: string };
    // Top-level "types" or a condition under "exports".
    return name && /"types":\s*"\.\/dist\//.test(text) ? [`--filter=${name}`] : [];
  });
  const built = spawnSync(
    "bunx",
    ["turbo", "run", "build", ...filters, "--output-logs=errors-only"],
    {
      cwd: repoRoot,
      stdio: "inherit",
    },
  );
  if (built.error || built.signal || built.status !== 0) {
    console.error("check-lint-ratchet: building the packages' types failed");
    process.exit(2);
  }
  // The generated declarations too: the mobile app's typed routes (.expo/types), which turbo runs
  // before that app's check-types, as the ratchet does here.
  const generated = spawnSync("bunx", ["turbo", "run", "typegen", "--output-logs=errors-only"], {
    cwd: repoRoot,
    stdio: "inherit",
  });
  if (generated.error || generated.signal || generated.status !== 0) {
    console.error("check-lint-ratchet: generating the typed declarations failed");
    process.exit(2);
  }
}

buildTypedPackages();
const covered = new Set((await Promise.all(TYPECHECKED_PROJECTS.map(listProject))).flat());

const run = spawnSync("bunx", ["vp", "lint", "-f", "json"], {
  cwd: repoRoot,
  encoding: "utf8",
  maxBuffer: 256 * 1024 * 1024,
  env: { ...process.env, [RATCHET_ENV]: "1" },
});
if (run.error || run.signal) {
  console.error(`check-lint-ratchet: Oxlint did not run (${run.error?.message ?? run.signal})`);
  process.exit(2);
}
let report: unknown;
try {
  report = JSON.parse(run.stdout);
} catch {
  console.error("check-lint-ratchet: could not parse Oxlint's JSON report");
  console.error(run.stderr || run.stdout);
  process.exit(2);
}
const counts = countRatchet(report as Parameters<typeof countRatchet>[0], covered);

if (process.argv.includes("--write-baseline")) {
  writeFileSync(baselinePath, `${JSON.stringify(counts, null, 2)}\n`);
  console.log(
    `Wrote ${total(counts)} ratcheted findings across ${Object.keys(counts).length} rule(s)`,
  );
  process.exit(0);
}

const baseline: RatchetCounts = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, "utf8"))
  : {};
const { increases, decreases, sourceEntries } = compareRatchet(counts, baseline);
for (const line of increases) {
  console.error(`FAIL ${line} (fix the new finding)`);
}
for (const line of sourceEntries) {
  console.error(`FAIL ${line} is fixed in source, never ratcheted (remove it from the baseline)`);
}
for (const line of decreases) {
  console.error(`STALE ${line} (lower it: bun scripts/check-lint-ratchet.ts --write-baseline)`);
}
if (increases.length || decreases.length || sourceEntries.length) {
  process.exit(1);
}
console.log(`check-lint-ratchet: OK (${total(baseline)} ratcheted findings, never more)`);

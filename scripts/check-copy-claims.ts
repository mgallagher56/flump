import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { HELP_ARTICLES } from "../packages/copy/src/help/articles";
import {
  appLineIsPromise,
  copyLines,
  isHelpStep,
  parseClaims,
  siteLineNeedsSorting,
  unsortedLines,
  validateClaims,
} from "./lib/copy-claims";
import type { ClaimProblem, ClaimsRecord, ClaimsRepoView, CopyLine } from "./lib/copy-claims";
import { buildImportGraph, nodeOfString, parseModule, reach } from "./lib/copy-map";
import type { ModuleInfo } from "./lib/copy-map";
import { extractCopyStrings } from "./lib/copy-strings";
import { collectFiles, MOBILE_SCAN_DIRS, readSource, repoRoot } from "./lib/scan";

const CLAIMS_DIR = "docs/copy/claims";
const SITE_DIR = "apps/marketing/src";
const SHARED_DIRS = ["packages/copy/src", "packages/ui/src", "packages/api-contract/src"];
const APP_DIRS = [
  "apps/web/app",
  ...MOBILE_SCAN_DIRS,
  ...SHARED_DIRS,
  "packages/finance-engine/src",
];
const SKIP =
  /\/(?:CookiesPage|PrivacyPage|TermsPage)\/|\/legal(?:Privacy|Terms)\.ts$|\/motion\/|\/appView\.ts$|\.(?:states|styles)\.ts$|fixtures\.ts$|TestData\.ts$|\/(?:testing|testUtils|test|test-vectors|foundations|templates|__fixtures__)\/|\/openapi\.ts$/;

export function loadClaims(root = repoRoot): {
  record: ClaimsRecord;
  problems: Array<ClaimProblem>;
} {
  const dir = join(root, CLAIMS_DIR);
  const names = readdirSync(dir).filter((name) => name.endsWith(".yaml"));
  return parseClaims(
    names.sort().map((name) => [name, readFileSync(join(dir, name), "utf8")] as const),
  );
}

function sharedLinesOnSite(): Array<CopyLine> {
  const modules = new Map<string, ModuleInfo>(
    collectFiles(repoRoot, [SITE_DIR, ...SHARED_DIRS])
      .filter((file) => !SKIP.test(file))
      .map((file) => [file, parseModule(readSource(repoRoot, file), file)] as const),
  );
  const graph = buildImportGraph(modules);
  const isOnSite = (file: string) => file.startsWith(SITE_DIR);
  const shown = new Set(
    [...modules.keys()].filter(isOnSite).flatMap((file) => [...reach(graph, modules, file).keys()]),
  );
  return [...modules.keys()]
    .filter((file) => !isOnSite(file))
    .flatMap((file) =>
      copyLines(file, extractCopyStrings(readSource(repoRoot, file), file)).filter(({ line }) =>
        shown.has(nodeOfString(file, modules.get(file), line)),
      ),
    )
    .filter((line) => !isHelpStep(HELP_ARTICLES, line));
}

function linesIn(dirs: Array<string>): Array<CopyLine> {
  return collectFiles(repoRoot, dirs)
    .filter((file) => !SKIP.test(file))
    .flatMap((file) => copyLines(file, extractCopyStrings(readSource(repoRoot, file), file)));
}

const repo: ClaimsRepoView = {
  read: (path) => {
    const full = join(repoRoot, path);
    return existsSync(full) && statSync(full).isFile() ? readFileSync(full, "utf8") : null;
  },
  sourceFiles: (path) => {
    const full = join(repoRoot, path);
    if (!existsSync(full)) {
      return [];
    }
    return statSync(full).isFile() ? [path] : collectFiles(repoRoot, [path]);
  },
};

function main() {
  const { record, problems } = loadClaims();
  const site = linesIn([SITE_DIR]);
  const apps = linesIn(APP_DIRS);
  const toSort = [
    ...[...site, ...sharedLinesOnSite()].filter((line) => siteLineNeedsSorting(line.text)),
    ...apps.filter((line) => appLineIsPromise(line.text)),
  ];

  if (process.argv.includes("--new")) {
    for (const { file, line, text } of unsortedLines(record, toSort)) {
      console.log(`    # ${file}:${line}\n    - ${JSON.stringify(text)}`);
    }
    return;
  }

  problems.push(
    ...validateClaims({
      record,
      copy: new Set([...site, ...apps].map((line) => line.text)),
      toSort,
      repo,
    }),
  );
  for (const { rule, message } of problems) {
    console.error(`FAIL [${rule}] ${message}`);
  }
  if (problems.length) {
    console.error(
      `Each claim in the copy needs proof in ${CLAIMS_DIR}/ (COPY-GUIDE 7.4). Run \`bun scripts/check-copy-claims.ts --new\` for the lines to add. If a line cannot be proven, change the line.`,
    );
    process.exit(1);
  }
  const lines = new Set(record.claims.flatMap((claim) => claim.lines)).size;
  console.log(
    `Copy claims ok: ${lines} lines rest on ${record.claims.length} facts, each with proof.`,
  );
}

if (import.meta.main) {
  main();
}

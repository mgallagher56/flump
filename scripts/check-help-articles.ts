import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HELP_ARTICLES } from "../packages/copy/src/help/articles";
import { loadFunctionalityMap } from "./lib/functionality-map-fs";
import {
  checkedArticles,
  helpedParts,
  labelProblems,
  linkProblems,
  mapParts,
  parseLeftOut,
  staleLeftOut,
  staleProblems,
  uncoveredNewParts,
  wordsInSources,
} from "./lib/help-articles";
import { collectFiles, MOBILE_SCAN_DIRS, readSource, repoRoot } from "./lib/scan";

const HELP_DIR = "packages/copy/src/help";
const MAP_PATHS = ["docs/system/functionality-map", "docs/system/value-map.yaml"];
const LEFT_OUT_PATH = "docs/help/no-article.yaml";

function git(...args: Array<string>): string | undefined {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return undefined;
  }
}

type AsItWas = { parts: Map<string, string>; articles: Set<string> };

const articlesIn = (loaded: unknown): ReadonlyArray<unknown> =>
  typeof loaded === "object" &&
  loaded !== null &&
  "HELP_ARTICLES" in loaded &&
  Array.isArray(loaded.HELP_ARTICLES)
    ? loaded.HELP_ARTICLES
    : [];

async function readCommit(commit: string): Promise<AsItWas> {
  const dir = mkdtempSync(join(tmpdir(), "help-articles-"));
  try {
    const paths = [...MAP_PATHS, HELP_DIR].filter(
      (path) => git("cat-file", "-e", `${commit}:${path}`) !== undefined,
    );
    const archive = execFileSync("git", ["archive", commit, ...paths], {
      cwd: repoRoot,
      maxBuffer: 64 * 1024 * 1024,
    });
    execFileSync("tar", ["-x", "-C", dir], { input: archive });
    const articlesFile = join(dir, HELP_DIR, "articles.ts");
    const loaded: unknown = existsSync(articlesFile) ? await import(articlesFile) : {};
    return {
      parts: mapParts(loadFunctionalityMap(dir).pages.map((entry) => entry.page)),
      articles: new Set(articlesIn(loaded).map((article) => JSON.stringify(article))),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const pages = loadFunctionalityMap(repoRoot).pages.map((entry) => entry.page);
const parts = mapParts(pages);
const leftOut = parseLeftOut(readFileSync(join(repoRoot, LEFT_OUT_PATH), "utf8"));

const sourcesIn = (dirs: Array<string>): Array<string> =>
  collectFiles(repoRoot, dirs)
    .filter((path) => !path.startsWith(`${HELP_DIR}/`))
    .map((path) => readSource(repoRoot, path));
const words = {
  phone: wordsInSources(sourcesIn([...MOBILE_SCAN_DIRS, "packages/copy/src"])),
  web: wordsInSources([
    ...sourcesIn(["apps/web/app", "packages/ui/src", "packages/copy/src"]),
    readSource(repoRoot, "apps/web/public/locales/en/common.json"),
  ]),
};

const failures = [
  ...linkProblems(HELP_ARTICLES, pages),
  ...labelProblems(HELP_ARTICLES, words),
].map(({ article, message }) => `${article}: ${message}`);
for (const part of staleLeftOut(leftOut, HELP_ARTICLES, parts)) {
  failures.push(`${LEFT_OUT_PATH}: ${part} is gone or has an article now, so remove its line`);
}

const base = git("merge-base", "origin/main", "HEAD")?.trim();
if (base) {
  const before = await readCommit(base);
  const stale = staleProblems({
    articles: HELP_ARTICLES,
    changedArticles: new Set(
      HELP_ARTICLES.flatMap((article) =>
        before.articles.has(JSON.stringify(article)) ? [] : [article.id],
      ),
    ),
    before: before.parts,
    now: parts,
    checked: checkedArticles(git("log", "--format=%B", `${base}..HEAD`) ?? ""),
  });
  failures.push(...stale.map(({ article, message }) => `${article}: ${message}`));
  const uncovered = uncoveredNewParts({
    articles: HELP_ARTICLES,
    before: before.parts,
    helped: helpedParts(pages),
    leftOut,
  });
  failures.push(
    ...uncovered.map(
      (part) =>
        `${part} is new and has no help article: add it to an article's parts in ${HELP_DIR}/, or to ${LEFT_OUT_PATH} with the reason`,
    ),
  );
} else if (process.env.CI) {
  console.error("check-help-articles: no merge base with origin/main here (a shallow clone?)");
  process.exit(2);
} else {
  console.log("check-help-articles: not compared with main, which is not here");
}

for (const failure of failures) {
  console.error(`FAIL ${failure}`);
}
if (failures.length > 0) {
  process.exit(1);
}
console.log(`Help articles ok: ${HELP_ARTICLES.length} articles`);

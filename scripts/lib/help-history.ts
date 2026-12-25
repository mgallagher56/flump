import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HelpArticle } from "../../packages/copy/src/help/article";
import type { FmPage } from "./functionality-map";
import { loadFunctionalityMap } from "./functionality-map-fs";
import {
  checkedArticles,
  helpedParts,
  mapParts,
  staleProblems,
  uncoveredNewParts,
  unknownChecked,
} from "./help-articles";

export const HELP_DIR = "packages/copy/src/help";
export const LEFT_OUT_PATH = "docs/help/no-article.yaml";
const MAP_PATHS = ["docs/system/functionality-map", "docs/system/value-map.yaml"];

const articlesIn = (loaded: unknown): ReadonlyArray<unknown> =>
  typeof loaded === "object" &&
  loaded !== null &&
  "HELP_ARTICLES" in loaded &&
  Array.isArray(loaded.HELP_ARTICLES)
    ? loaded.HELP_ARTICLES
    : [];

export async function failuresSinceMain(input: {
  root: string;
  pages: ReadonlyArray<FmPage>;
  articles: ReadonlyArray<HelpArticle>;
  leftOut: ReadonlyMap<string, string>;
}): Promise<Array<string> | "no merge base"> {
  const { root, pages, articles, leftOut } = input;
  const git = (...args: Array<string>): string | undefined => {
    try {
      return execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return undefined;
    }
  };
  const readCommit = async (commit: string) => {
    const dir = mkdtempSync(join(tmpdir(), "help-articles-"));
    try {
      const paths = [...MAP_PATHS, HELP_DIR].filter(
        (path) => git("cat-file", "-e", `${commit}:${path}`) !== undefined,
      );
      const archive = execFileSync("git", ["archive", commit, ...paths], {
        cwd: root,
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
  };

  const base = git("merge-base", "origin/main", "HEAD")?.trim();
  if (!base) {
    return "no merge base";
  }
  const before = await readCommit(base);
  const checked = checkedArticles(git("log", "--format=%B", `${base}..HEAD`) ?? "");
  const stale = staleProblems({
    articles,
    changedArticles: new Set(
      articles.flatMap((article) =>
        before.articles.has(JSON.stringify(article)) ? [] : [article.id],
      ),
    ),
    before: before.parts,
    now: mapParts(pages),
    checked,
  });
  const uncovered = uncoveredNewParts({
    articles,
    before: before.parts,
    helped: helpedParts(pages),
    leftOut,
  });
  return [
    ...stale.map(({ article, message }) => `${article}: ${message}`),
    ...uncovered.map(
      (part) =>
        `${part} is new and has no help article: add it to an article's parts in ${HELP_DIR}/, or to ${LEFT_OUT_PATH} with the reason`,
    ),
    ...unknownChecked(checked, articles).map(
      (id) => `Help-checked: ${id} in a commit message names no article`,
    ),
  ];
}

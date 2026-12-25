import { helpPictureName } from "../../packages/copy/src/help/article";
import type { HelpArticle, HelpWay } from "../../packages/copy/src/help/article";
import { shows } from "./app-words";
import type { AppWords } from "./app-words";
import type { FmPage } from "./functionality-map";

type HelpApp = "phone" | "web";
const WAYS = ["phone", "web"] as const;

export type HelpProblem = { article: string; message: string };

const partKey = (page: Pick<FmPage, "app" | "id">, sectionId: string): string =>
  `${page.app}/${page.id}.${sectionId}`;

export function mapParts(pages: ReadonlyArray<FmPage>): Map<string, string> {
  const parts = new Map<string, string>();
  for (const page of pages) {
    for (const section of page.sections) {
      parts.set(
        partKey(page, section.id),
        JSON.stringify({
          route: page.route,
          purpose: page.purpose,
          component: section.component,
          facts: [...(section.facts_read ?? [])].sort(),
          figures: [...(section.figures_shown ?? [])].sort(),
        }),
      );
    }
  }
  return parts;
}

export const helpedParts = (pages: ReadonlyArray<FmPage>): Array<string> =>
  pages.flatMap((page) =>
    page.app !== "marketing" && page.auth === "required"
      ? page.sections.map((section) => partKey(page, section.id))
      : [],
  );

const waysOf = (article: HelpArticle): Array<[HelpApp, HelpWay]> =>
  WAYS.flatMap((app): Array<[HelpApp, HelpWay]> => {
    const way = article[app];
    return way ? [[app, way]] : [];
  });

function matchesRoute(path: string, route: string): boolean {
  const here = path.split(/[?#]/)[0]?.split("/") ?? [];
  const there = route.split("/");
  return (
    here.length === there.length &&
    there.every((part, at) => (part.startsWith(":") ? here[at] !== "" : part === here[at]))
  );
}

export function linkProblems(
  articles: ReadonlyArray<HelpArticle>,
  pages: ReadonlyArray<FmPage>,
): Array<HelpProblem> {
  const parts = mapParts(pages);
  const ids = new Set(articles.map((article) => article.id));
  const seen = new Set<string>();
  const problems: Array<HelpProblem> = [];
  for (const article of articles) {
    const say = (message: string) => problems.push({ article: article.id, message });
    if (seen.has(article.id)) {
      say("two articles have this id");
    }
    seen.add(article.id);
    if (article.parts.length === 0) {
      say("names no part of the features map");
    }
    for (const part of article.parts) {
      if (!parts.has(part)) {
        say(`${part} is not in docs/system/functionality-map/pages: it was renamed or removed`);
      }
    }
    for (const other of article.related) {
      if (!ids.has(other) || other === article.id) {
        say(`related article "${other}" does not exist`);
      }
    }
    for (const [app, way] of waysOf(article)) {
      const mapApp = app === "phone" ? "mobile" : "web";
      const routes = pages.flatMap((page) => (page.app === mapApp ? [page.route] : []));
      if (!routes.some((route) => matchesRoute(way.open.path, route))) {
        say(`${app}: no page has the address ${way.open.path}`);
      }
      if (!article.parts.some((part) => part.startsWith(`${mapApp}/`))) {
        say(`has steps for ${app} but names no ${mapApp} part of the features map`);
      }
    }
  }
  return problems;
}

export function pictureProblems(
  articles: ReadonlyArray<HelpArticle>,
  files: ReadonlyArray<string>,
): Array<HelpProblem> {
  const there = new Set(files);
  const wanted = new Set<string>();
  const problems: Array<HelpProblem> = [];
  for (const article of articles) {
    for (const [app, way] of waysOf(article)) {
      for (const step of Object.keys(way.pictures ?? {}).map(Number)) {
        if (way.steps[step - 1] === undefined) {
          problems.push({
            article: article.id,
            message: `${app}: there is a picture for step ${step}, which does not exist`,
          });
        }
        for (const theme of ["light", "dark"]) {
          const file = `${helpPictureName(article, app, step)}-${theme}.webp`;
          wanted.add(file);
          if (!there.has(file)) {
            problems.push({
              article: article.id,
              message: `${file} is missing: take it with the help-pictures journey`,
            });
          }
        }
      }
    }
  }
  const unused = files.filter((file) => !wanted.has(file));
  return [
    ...problems,
    ...unused.map((file) => ({ article: file, message: "no step shows this picture: delete it" })),
  ];
}

const labelsIn = (text: string): Array<string> =>
  [...text.matchAll(/\*\*(.+?)\*\*/g)].flatMap((match) => match[1] ?? []);

export function labelProblems(
  articles: ReadonlyArray<HelpArticle>,
  words: Readonly<Record<HelpApp, AppWords>>,
): Array<HelpProblem> {
  return articles.flatMap((article) => {
    const say = (label: string, where: string): HelpProblem => ({
      article: article.id,
      message: `"${label}" is not on any screen of ${where}: read the screen and correct the step`,
    });
    const ways = waysOf(article);
    const inSteps = ways.flatMap(([app, way]) =>
      way.steps
        .flatMap(labelsIn)
        .flatMap((label) =>
          shows(words[app], label)
            ? []
            : [say(label, app === "phone" ? "the phone app" : "the website")],
        ),
    );
    const inAnswers = [article.answer, ...(article.questions ?? []).map((q) => q.answer)]
      .flatMap(labelsIn)
      .flatMap((label) =>
        ways.some(([app]) => shows(words[app], label)) ? [] : [say(label, "the apps")],
      );
    return [...inSteps, ...inAnswers];
  });
}

export const checkedArticles = (commitMessages: string): Set<string> =>
  new Set(
    [...commitMessages.matchAll(/^Help-checked:[ \t]*(.+)$/gm)].flatMap((match) =>
      (match[1] ?? "").split(/[\s,]+/).filter((id) => id !== ""),
    ),
  );

export function staleProblems(input: {
  articles: ReadonlyArray<HelpArticle>;
  changedArticles: ReadonlySet<string>;
  before: ReadonlyMap<string, string>;
  now: ReadonlyMap<string, string>;
  checked: ReadonlySet<string>;
}): Array<HelpProblem> {
  return input.articles.flatMap((article) => {
    const changed = article.parts.filter((part) => {
      const was = input.before.get(part);
      return was !== undefined && input.now.has(part) && was !== input.now.get(part);
    });
    return changed.length === 0 ||
      input.changedArticles.has(article.id) ||
      input.checked.has(article.id)
      ? []
      : [
          {
            article: article.id,
            message: `${changed.join(", ")} changed on this branch: correct the article and retake its pictures, or if both are still right add this line to a commit message: Help-checked: ${article.id}`,
          },
        ];
  });
}

export function uncoveredNewParts(input: {
  articles: ReadonlyArray<HelpArticle>;
  before: ReadonlyMap<string, string>;
  helped: ReadonlyArray<string>;
  leftOut: ReadonlyMap<string, string>;
}): Array<string> {
  const covered = new Set(input.articles.flatMap((article) => article.parts));
  return input.helped.filter(
    (part) => !input.before.has(part) && !covered.has(part) && !input.leftOut.has(part),
  );
}

export function parseLeftOut(text: string): Map<string, string> {
  const parsed: unknown = Bun.YAML.parse(text) ?? {};
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("docs/help/no-article.yaml is not a list of `part: reason` lines");
  }
  return new Map(
    Object.entries(parsed).map(([part, reason]) => {
      if (typeof reason !== "string" || reason.trim() === "") {
        throw new Error(`docs/help/no-article.yaml: ${part} has no reason`);
      }
      return [part, reason];
    }),
  );
}

export const staleLeftOut = (
  leftOut: ReadonlyMap<string, string>,
  articles: ReadonlyArray<HelpArticle>,
  parts: ReadonlyMap<string, string>,
): Array<string> => {
  const covered = new Set(articles.flatMap((article) => article.parts));
  return [...leftOut.keys()].filter((part) => !parts.has(part) || covered.has(part));
};

export function renderHelpView(
  pages: ReadonlyArray<FmPage>,
  articles: ReadonlyArray<HelpArticle>,
  leftOut: ReadonlyMap<string, string>,
): string {
  const explains = new Map<string, Array<string>>();
  for (const article of articles) {
    for (const part of article.parts) {
      explains.set(part, [...(explains.get(part) ?? []), article.id]);
    }
  }
  const helped = helpedParts(pages);
  const withArticle = helped.filter((part) => explains.has(part));
  const without = helped.filter((part) => !explains.has(part) && !leftOut.has(part));
  return `${[
    "<!-- Generated by scripts/generate-functionality-map.ts from packages/copy/src/help/ and docs/system/functionality-map/. Do not edit by hand. -->",
    "",
    "# Help articles by part of the app",
    "",
    `${withArticle.length} of ${helped.length} parts have an article, and ${without.length} have neither an article nor a note.`,
    "",
    "## With an article",
    "",
    "| Part | Articles |",
    "| --- | --- |",
    ...withArticle.map((part) => `| ${part} | ${(explains.get(part) ?? []).join(", ")} |`),
    "",
    "## With no article yet",
    "",
    ...without.map((part) => `- ${part}`),
    "",
    "## Left out, with the reason",
    "",
    ...[...leftOut].map(([part, reason]) => `- ${part}: ${reason}`),
  ].join("\n")}\n`;
}

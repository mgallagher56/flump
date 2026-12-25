import MiniSearch from "minisearch";
import type { HelpArticle } from "./article.js";
import { plainHelpText } from "./article.js";

const LITTLE_WORDS = new Set(
  "a an and are can do does for how i in is it me my of on the to what when where which why with".split(
    " ",
  ),
);

const readWord = (word: string): string | null => {
  const lower = word.toLowerCase().replaceAll(/['’]/g, "");
  return LITTLE_WORDS.has(lower) ? null : lower;
};

const stepsOf = (article: HelpArticle): string =>
  plainHelpText(
    [...(article.phone?.steps ?? []), ...(article.web?.steps ?? [])].join(" ") +
      (article.questions ?? []).map((q) => ` ${q.question} ${q.answer}`).join(""),
  );

/** Searches the articles given, on the device: what a person types is never sent anywhere. */
export function createHelpSearch(
  articles: ReadonlyArray<HelpArticle>,
): (typed: string) => Array<HelpArticle> {
  const byId = new Map(articles.map((article) => [article.id, article]));
  const index = new MiniSearch({
    fields: ["title", "words", "answer", "steps"],
    processTerm: readWord,
    searchOptions: {
      boost: { title: 4, words: 3, answer: 1.5 },
      prefix: true,
      fuzzy: (term) => (term.length > 4 ? 0.25 : false),
    },
  });
  index.addAll(
    articles.map((article) => ({
      id: article.id,
      title: article.title,
      words: article.words,
      answer: article.answer,
      steps: stepsOf(article),
    })),
  );
  return (typed) => index.search(typed).flatMap((hit) => byId.get(String(hit.id)) ?? []);
}

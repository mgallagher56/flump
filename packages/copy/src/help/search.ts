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

/** Whether there is a word to look for yet: "how do i" has none, so nothing has been missed. */
export const hasSearchWord = (typed: string): boolean =>
  typed.split(/[\s\p{P}]+/u).some((word) => word !== "" && readWord(word) !== null);

/** What a search reads of one thing it can find. */
export interface SearchText {
  readonly title: string;
  /** Everyday words for it that are not on screen. */
  readonly words?: string;
  /** The short line people read under the title. */
  readonly answer?: string;
  readonly steps?: string;
  /** Under 1 for a thing that comes after the others when both have the word. */
  readonly weight?: number;
}

/** Searches the things given, on the device: what a person types is never sent anywhere. */
export function createSearch<T>(
  items: ReadonlyArray<T>,
  textOf: (item: T) => SearchText,
): (typed: string) => Array<T> {
  const texts = items.map(textOf);
  const index = new MiniSearch({
    fields: ["title", "words", "answer", "steps"],
    processTerm: readWord,
    searchOptions: {
      boost: { title: 4, words: 3, answer: 1.5 },
      boostDocument: (id) => texts[Number(id)]?.weight ?? 1,
      prefix: true,
      fuzzy: (term) => (term.length > 4 ? 0.25 : false),
    },
  });
  index.addAll(texts.map((text, id) => ({ id, ...text })));
  return (typed) => index.search(typed).flatMap((hit) => items[Number(hit.id)] ?? []);
}

export const createHelpSearch = (
  articles: ReadonlyArray<HelpArticle>,
): ((typed: string) => Array<HelpArticle>) =>
  createSearch(articles, (article) => ({
    title: article.title,
    words: article.words,
    answer: article.answer,
    steps: stepsOf(article),
  }));

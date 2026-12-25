import type { FeatureKey } from "@flump/api-contract";
import { ACCOUNTS_ARTICLES } from "./accountsArticles.js";
import type { HelpArticle } from "./article.js";
import { BUDGET_ARTICLES } from "./budgetArticles.js";
import { INCOME_ARTICLES } from "./incomeArticles.js";
import { START_ARTICLES } from "./startArticles.js";
import { YOU_ARTICLES } from "./youArticles.js";

/** Every help article, in the order its topic lists it. */
export const HELP_ARTICLES: ReadonlyArray<HelpArticle> = [
  ...START_ARTICLES,
  ...ACCOUNTS_ARTICLES,
  ...BUDGET_ARTICLES,
  ...INCOME_ARTICLES,
  ...YOU_ARTICLES,
];

/** The articles a person can read, with the questions that are about something open to them. */
export const openHelpArticles = (
  isOpen: (feature: FeatureKey) => boolean,
): ReadonlyArray<HelpArticle> => {
  const isShown = ({ feature }: { readonly feature?: FeatureKey }) =>
    feature === undefined || isOpen(feature);
  const withOpenQuestions = (article: HelpArticle): HelpArticle =>
    article.questions ? { ...article, questions: article.questions.filter(isShown) } : article;
  return HELP_ARTICLES.flatMap((article) => (isShown(article) ? [withOpenQuestions(article)] : []));
};

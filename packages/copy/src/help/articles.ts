import type { FeatureKey } from "@flump/api-contract";
import { ACCOUNTS_ARTICLES } from "./accountsArticles.js";
import { AI_ARTICLES } from "./aiArticles.js";
import type { HelpArticle } from "./article.js";
import { BUDGET_ARTICLES } from "./budgetArticles.js";
import { DEBT_ARTICLES } from "./debtArticles.js";
import { INCOME_ARTICLES } from "./incomeArticles.js";
import { SAVINGS_ARTICLES } from "./savingsArticles.js";
import { START_ARTICLES } from "./startArticles.js";
import { WORK_ARTICLES } from "./workArticles.js";
import { YOU_ARTICLES } from "./youArticles.js";

/** Every help article, in the order its topic lists it. */
export const HELP_ARTICLES: ReadonlyArray<HelpArticle> = [
  ...START_ARTICLES,
  ...ACCOUNTS_ARTICLES,
  ...BUDGET_ARTICLES,
  ...INCOME_ARTICLES,
  ...WORK_ARTICLES,
  ...SAVINGS_ARTICLES,
  ...DEBT_ARTICLES,
  ...AI_ARTICLES,
  ...YOU_ARTICLES,
];

type IsOpen = (feature: FeatureKey) => boolean;

/** Whether everything an article or a question is about is open. */
export const isHelpOpenTo = (
  { feature, alsoNeeds }: Pick<HelpArticle, "feature" | "alsoNeeds">,
  isOpen: IsOpen,
): boolean => [feature, alsoNeeds].every((key) => key === undefined || isOpen(key));

/** The articles a person can read, with the questions that are about something open to them. */
export const openHelpArticles = (isOpen: IsOpen): ReadonlyArray<HelpArticle> =>
  HELP_ARTICLES.flatMap((article) => {
    if (!isHelpOpenTo(article, isOpen)) {
      return [];
    }
    const questions = article.questions?.filter((one) => isHelpOpenTo(one, isOpen));
    return [questions ? { ...article, questions } : article];
  });

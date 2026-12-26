import { APP_SEARCH, TOPIC_LOOK } from "@flump/copy/help/appSearch";
import { HELP_TOPICS } from "@flump/copy/help/article";
import type { HelpArticle } from "@flump/copy/help/article";
import { openHelpArticles } from "@flump/copy/help/articles";
import { isAreaOpen } from "./pageSwitches";
import type { MoreNavFacts } from "./pageSwitches";

export const phoneHelpArticles = (facts: MoreNavFacts): ReadonlyArray<HelpArticle> =>
  openHelpArticles((feature) => isAreaOpen(facts, feature)).filter(({ phone }) => phone);

export const helpRow = ({ id, title, topic }: HelpArticle) => ({
  slug: id,
  title,
  description: HELP_TOPICS.find(({ key }) => key === topic)?.title ?? APP_SEARCH.help,
  ...TOPIC_LOOK[topic],
});

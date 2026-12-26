import { openHelpArticles } from "@flump/copy/help/articles";
import { helpArticlePath } from "./helpLink";
import { isAreaOpen, isHelpOpen } from "./openAreas";
import { realPaths } from "./toolSlugs";

export const sitePaths = (): ReadonlyArray<string> => [
  ...realPaths(),
  ...(isHelpOpen()
    ? openHelpArticles(isAreaOpen).map((article) => helpArticlePath(article.id))
    : []),
];

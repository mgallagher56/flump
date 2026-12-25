import { APP_HELP, APP_SEARCH } from "@flump/copy/help/appSearch";
import { helpPictureName, helpTextParts } from "@flump/copy/help/article";
import type { HelpArticle } from "@flump/copy/help/article";
import { Button, Heading, Icon } from "@repo/ui";
import type { Theme } from "@repo/ui";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import {
  searchBack,
  searchGroup,
  searchPicture,
  searchSteps,
  searchText,
} from "../AppSearch/AppSearch.styles";
import type { SearchItem } from "../AppSearch/searchItems";

const Words: FC<{ text: string }> = ({ text }) =>
  helpTextParts(text).map((part) =>
    part.strong ? <strong key={part.text}>{part.text}</strong> : part.text,
  );

const LastPicture: FC<{ article: HelpArticle; marketingUrl: string; theme: Theme }> = ({
  article,
  marketingUrl,
  theme,
}) => {
  const [hasFailed, setHasFailed] = useState(false);
  const last = Object.entries(article.web?.pictures ?? {}).at(-1);
  if (!last || hasFailed) {
    return null;
  }
  const [step, alt] = last;
  const name = helpPictureName(article, "web", Number(step));
  return (
    <img
      alt={alt}
      className={searchPicture()}
      height={750}
      src={`${marketingUrl}/help-pictures/${name}-${theme}.webp`}
      width={1280}
      onError={() => setHasFailed(true)}
    />
  );
};

export interface SearchAnswerProps {
  item: SearchItem;
  theme: Theme;
  siteWithArticle?: string;
  onBack: () => void;
  onLeave: () => void;
}

export const SearchAnswer: FC<SearchAnswerProps> = ({
  item,
  theme,
  siteWithArticle,
  onBack,
  onLeave,
}) => {
  const { article, title, line, under, path } = item;
  return (
    <>
      <div className={searchBack()}>
        <Button size="sm" variant="ghost" onClick={onBack}>
          {APP_SEARCH.back}
        </Button>
      </div>
      <Heading as="h3" id="app-search-answer" size="md" tabIndex={-1}>
        {title}
      </Heading>
      <p className={searchText()}>{article?.answer ?? line ?? under}</p>
      <div>
        <Button asChild>
          <Link to={path} onClick={onLeave}>
            {article?.web?.open.label ?? APP_SEARCH.open(title)}
          </Link>
        </Button>
      </div>
      {article?.web ? (
        <ol className={searchSteps()}>
          {article.web.steps.map((step) => (
            <li key={step}>
              <Words text={step} />
            </li>
          ))}
        </ol>
      ) : null}
      {article && siteWithArticle ? (
        <LastPicture
          key={article.id}
          article={article}
          marketingUrl={siteWithArticle}
          theme={theme}
        />
      ) : null}
      {article?.questions?.map(({ question, answer }) => (
        <div className={searchGroup()} key={question}>
          <Heading as="h4" size="sm">
            {question}
          </Heading>
          <p className={searchText()}>
            <Words text={answer} />
          </p>
        </div>
      ))}
      {article && siteWithArticle ? (
        <div>
          <Button asChild size="sm" variant="link">
            <a href={`${siteWithArticle}/help/${article.id}`} rel="noreferrer" target="_blank">
              {APP_HELP.fullArticle}
              <Icon icon={ExternalLink} size="sm" />
            </a>
          </Button>
        </div>
      ) : null}
    </>
  );
};

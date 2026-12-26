import type { HelpArticle } from "@flump/copy/help/article";
import { LiveRegion, TextInput } from "@repo/ui";
import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { helpArticlePath, helpTopicPath } from "../../utils/helpLink";
import {
  field,
  resultAnswer,
  resultLink,
  resultList,
  resultTitle,
  status,
  topicsLink,
} from "./HelpSearch.styles";

const MOST_RESULTS = 6;

type FindArticles = (typed: string) => ReadonlyArray<HelpArticle>;

export interface HelpSearchProps {
  articles: ReadonlyArray<HelpArticle>;
  placeholder: string;
  size?: "md" | "lg";
  children?: ReactNode;
}

const resultsLine = (count: number): string => {
  if (count === 0) {
    return "No articles match those words. Try different ones.";
  }
  return count === 1 ? "1 article" : `${count} articles`;
};

export const HelpSearch: FC<HelpSearchProps> = ({
  articles,
  placeholder,
  size = "md",
  children,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [find, setFind] = useState<FindArticles | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const loadSearch = useCallback(() => {
    if (find) {
      return;
    }
    import("@flump/copy/help/search").then(
      ({ createHelpSearch }) => {
        setFind(() => createHelpSearch(articles));
        setHasFailed(false);
      },
      () => setHasFailed(true),
    );
  }, [articles, find]);

  useEffect(() => {
    const early = inputRef.current?.value;
    if (early) {
      setTyped(early);
      loadSearch();
    }
  }, [loadSearch]);

  const words = typed.trim();
  const results = words && find ? find(words).slice(0, MOST_RESULTS) : null;
  const failure = words && hasFailed ? "Search did not load." : "";
  const line = results ? resultsLine(results.length) : failure;

  return (
    <search>
      <TextInput
        aria-label="Search help"
        autoComplete="off"
        className={field({ size })}
        onChange={(event) => {
          loadSearch();
          setTyped(event.target.value);
        }}
        onFocus={loadSearch}
        placeholder={placeholder}
        prefix={<Search size={20} />}
        ref={inputRef}
        type="search"
        value={typed}
      />
      <LiveRegion announceInitial message={line} visuallyHidden />
      {line ? (
        <p aria-hidden="true" className={status}>
          {line}
        </p>
      ) : null}
      {failure && !results ? (
        <p className={status}>
          <Link className={topicsLink} to={helpTopicPath("topics")}>
            See all topics
          </Link>
        </p>
      ) : null}
      {results && results.length > 0 ? (
        <ul aria-label="Search results" className={resultList}>
          {results.map((article) => (
            <li key={article.id}>
              <Link className={resultLink} to={helpArticlePath(article.id)}>
                <span className={resultTitle}>{article.title}</span>
                {size === "lg" && <span className={resultAnswer}>{article.answer}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {results ? null : children}
    </search>
  );
};

import { APP_SEARCH, FIRST_ARTICLES } from "@flump/copy/help/appSearch";
import { HELP_TOPICS } from "@flump/copy/help/article";
import type { HelpTopicKey } from "@flump/copy/help/article";
import { isHelpOpenTo } from "@flump/copy/help/articles";
import { createSearch, hasSearchWord } from "@flump/copy/help/search";
import { Search } from "@flump/icons/web";
import { Button, Dialog, Heading, Icon, IconTile, LiveRegion, TextInput } from "@repo/ui";
import type { Theme } from "@repo/ui";
import { Suspense, useMemo, useRef, useState } from "react";
import type { FC, KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { LazySendFeedbackDialog } from "~/features/send-feedback/lazySendFeedbackDialog";
import { useExample } from "~/hooks/useExample";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootData } from "~/hooks/useRootData";
import { useSpaces } from "~/hooks/useSpaces";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { menuRow } from "../AppMenu/AppMenu.styles";
import { navLabel } from "../buildNavManifest";
import { SearchAnswer } from "../SearchAnswer/SearchAnswer";
import { SEARCH_BUTTON_ID } from "../SearchButton/searchButtonId";
import {
  searchGroup,
  searchGroupHeading,
  searchKeys,
  searchList,
  searchOptionText,
  searchPane,
  searchPanes,
  searchText,
  searchUnder,
} from "./AppSearch.styles";
import { articleItems, guideItems, placeItems } from "./searchItems";
import type { SearchItem } from "./searchItems";
import { usePublicAreas } from "./usePublicAreas";

const LIST_ID = "app-search-results";
const MOST_IN_A_GROUP = 4;

interface ResultGroup {
  heading: string;
  items: ReadonlyArray<SearchItem>;
}

const searchIn = (items: ReadonlyArray<SearchItem>) =>
  createSearch(items, ({ title, under, line, words, weight, article }) => ({
    title,
    weight,
    words: article?.words ?? words,
    answer: article?.answer ?? line ?? under,
    steps: article
      ? [
          ...(article.web?.steps ?? []),
          ...(article.questions ?? []).flatMap((q) => [q.question, q.answer]),
        ].join(" ")
      : undefined,
  }));

const optionId = (index: number) => `app-search-option-${index}`;

const scrollToOption = (index: number) =>
  document.getElementById(optionId(index))?.scrollIntoView?.({ block: "nearest" });

interface SearchBodyProps {
  theme: Theme;
  onLeave: () => void;
  onTellUs?: (typed: string) => void;
}

const SearchBody: FC<SearchBodyProps> = ({ theme, onLeave, onTellUs }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { enabledPages, country } = useSavedProfile();
  const features = useRolloutFeatures();
  const { canSwitch, inBusiness } = useSpaces();
  const marketingUrl = useRootData()?.marketingUrl;
  const isExample = useExample() !== null;
  const publicAreas = usePublicAreas();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [topic, setTopic] = useState<HelpTopicKey | null>(null);
  const [marked, setMarked] = useState(0);
  const [isReading, setIsReading] = useState(false);

  const { articles, findPlaces, findArticles, findGuides } = useMemo(() => {
    const facts = {
      enabledPages: enabledPages ?? [],
      features,
      country,
      business: inBusiness,
      hasBusiness: canSwitch,
      isExample,
    };
    const label = (key: string) => navLabel(t, key);
    const help = articleItems(facts);
    return {
      articles: help,
      findPlaces: searchIn(placeItems(facts, label)),
      findArticles: searchIn(help),
      findGuides: searchIn(guideItems(facts, label)),
    };
  }, [enabledPages, features, country, inBusiness, canSwitch, isExample, t]);

  const typed = hasSearchWord(text) ? text.trim() : "";
  const chosenTopic = HELP_TOPICS.find(({ key }) => key === topic);

  const resultGroups = (): ReadonlyArray<ResultGroup> => {
    if (chosenTopic) {
      return [
        {
          heading: chosenTopic.title,
          items: articles.filter(({ article }) => article?.topic === chosenTopic.key),
        },
      ];
    }
    if (typed === "") {
      return [
        {
          heading: APP_SEARCH.first,
          items: articles.filter(({ key }) => FIRST_ARTICLES.includes(key)),
        },
      ];
    }
    const places = {
      heading: APP_SEARCH.goTo,
      items: findPlaces(typed).slice(0, MOST_IN_A_GROUP),
    };
    const help = {
      heading: APP_SEARCH.help,
      items: findArticles(typed).slice(0, MOST_IN_A_GROUP),
    };
    const guides = {
      heading: APP_SEARCH.guides,
      items: findGuides(typed).slice(0, MOST_IN_A_GROUP),
    };
    const namesAPage = places.items[0]?.title.toLowerCase().startsWith(typed.toLowerCase());
    return namesAPage ? [places, help, guides] : [help, places, guides];
  };
  const groups = resultGroups().filter(({ items }) => items.length > 0);
  const results = groups.flatMap(({ items }) => items);
  const current = results[marked];

  const start = (next: string, nextTopic: HelpTopicKey | null = null) => {
    setText(next);
    setTopic(nextTopic);
    setMarked(0);
    scrollToOption(0);
    setIsReading(false);
  };
  const choose = (item: SearchItem, index: number) => {
    if (item.article) {
      flushSync(() => {
        setMarked(index);
        setIsReading(true);
      });
      document.getElementById("app-search-answer")?.focus();
      return;
    }
    onLeave();
    void navigate(item.path);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || !current) {
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(current, marked);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const by = event.key === "ArrowDown" ? 1 : -1;
      const next = (marked + by + results.length) % results.length;
      setMarked(next);
      scrollToOption(next);
    }
  };

  const isOnSite =
    publicAreas.includes("helpCentre") &&
    isHelpOpenTo(current?.article ?? {}, (feature) => publicAreas.includes(feature));

  const option = (item: SearchItem) => {
    const index = results.indexOf(item);
    return (
      <div
        aria-selected={index === marked}
        className={menuRow({ current: index === marked })}
        id={optionId(index)}
        key={item.key}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a combobox option holds an icon and two lines, which <option> cannot.
        role="option"
        tabIndex={-1}
        onClick={() => choose(item, index)}
        onKeyDown={onKeyDown}
      >
        <IconTile icon={item.icon} size={32} tone={item.tone} />
        <span className={searchOptionText()}>
          {item.title}
          {item.under !== item.title && <span className={searchUnder()}>{item.under}</span>}
        </span>
      </div>
    );
  };

  return (
    <>
      <TextInput
        aria-activedescendant={current ? optionId(marked) : undefined}
        aria-autocomplete="list"
        aria-controls={LIST_ID}
        aria-describedby="app-search-keys"
        aria-expanded={results.length > 0}
        aria-label={APP_SEARCH.label}
        autoComplete="off"
        id="app-search-input"
        prefix={<Icon icon={Search} size="sm" />}
        ref={inputRef}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a combobox is an input with this role; the rule does not see through TextInput.
        role="combobox"
        spellCheck={false}
        type="text"
        value={text}
        onChange={(event) => start(event.target.value)}
        onFocus={() => setIsReading(false)}
        onKeyDown={onKeyDown}
      />
      <LiveRegion
        announceInitial
        message={typed ? APP_SEARCH.found(results.length) : ""}
        visuallyHidden
      />
      <div className={searchPanes()}>
        <div className={searchPane({ onPhone: !isReading })}>
          <div
            aria-label={APP_SEARCH.label}
            className={searchList()}
            id={LIST_ID}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the options are not plain text, so <datalist> cannot hold them.
            role="listbox"
          >
            {groups.map(({ heading, items }) => (
              <div
                aria-label={heading}
                className={searchGroup()}
                key={heading}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- <optgroup> belongs to a <select>.
                role="group"
              >
                <p aria-hidden="true" className={searchGroupHeading()}>
                  {heading}
                </p>
                {items.map(option)}
              </div>
            ))}
          </div>
          {results.length > 0 ? (
            <p className={searchKeys()} id="app-search-keys">
              {APP_SEARCH.keys}
            </p>
          ) : (
            <>
              {typed ? (
                <>
                  <Heading as="h3" size="md">
                    {APP_SEARCH.nothing(typed)}
                  </Heading>
                  <p className={searchText()}>{APP_SEARCH.nothingLine}</p>
                </>
              ) : (
                <Heading as="h3" size="sm">
                  {APP_SEARCH.topics}
                </Heading>
              )}
              <div className={searchGroup()}>
                {HELP_TOPICS.filter(({ key }) =>
                  articles.some(({ article }) => article?.topic === key),
                ).map(({ key, title }) => (
                  <button
                    className={menuRow()}
                    key={key}
                    type="button"
                    onClick={() => {
                      start("", key);
                      inputRef.current?.focus();
                    }}
                  >
                    {title}
                  </button>
                ))}
              </div>
              {typed && onTellUs ? (
                <>
                  <Heading as="h3" size="sm">
                    {APP_SEARCH.missingTitle}
                  </Heading>
                  <p className={searchText()}>{APP_SEARCH.missingLine}</p>
                  <div>
                    <Button variant="outline" onClick={() => onTellUs(typed)}>
                      {APP_SEARCH.missingAction}
                    </Button>
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
        {current ? (
          <section
            aria-labelledby="app-search-answer"
            className={searchPane({ onPhone: isReading })}
            key={current.key}
          >
            <SearchAnswer
              item={current}
              theme={theme}
              siteWithArticle={isOnSite ? marketingUrl : undefined}
              onBack={() => inputRef.current?.focus()}
              onLeave={onLeave}
            />
          </section>
        ) : null}
      </div>
    </>
  );
};

export interface AppSearchProps {
  open: boolean;
  theme: Theme;
  onOpenChange: (open: boolean) => void;
}

const isShown = (control: HTMLElement) => getComputedStyle(control).display !== "none";
const findOpener = () =>
  [
    ...document.querySelectorAll<HTMLElement>(`#${SEARCH_BUTTON_ID}`),
    ...document.querySelectorAll<HTMLElement>("[data-top-bar] button[aria-expanded]"),
  ].find(isShown) ?? null;

export const AppSearch: FC<AppSearchProps> = ({ open, theme, onOpenChange }) => {
  const [missed, setMissed] = useState<string | null>(null);
  const isExample = useExample() !== null;
  const close = () => onOpenChange(false);
  return (
    <>
      <Dialog
        readOnly
        id="app-search"
        initialFocus={() => document.getElementById("app-search-input")}
        open={open}
        returnFocusTo={findOpener}
        size="xl"
        title={APP_SEARCH.title}
        onOpenChange={onOpenChange}
      >
        <SearchBody
          theme={theme}
          onLeave={close}
          onTellUs={
            isExample
              ? undefined
              : (typed) => {
                  close();
                  setMissed(typed);
                }
          }
        />
      </Dialog>
      {missed === null ? null : (
        <Suspense fallback={null}>
          <LazySendFeedbackDialog
            open
            initialMessage={APP_SEARCH.missingMessage(missed)}
            returnFocusTo={findOpener}
            onClose={() => setMissed(null)}
          />
        </Suspense>
      )}
    </>
  );
};

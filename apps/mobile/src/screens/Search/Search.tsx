import { APP_SEARCH, FIRST_ARTICLES, TOPIC_LOOK } from "@flump/copy/help/appSearch";
import { HELP_TOPICS } from "@flump/copy/help/article";
import type { HelpArticle, HelpTopicKey } from "@flump/copy/help/article";
import { createHelpSearch, createSearch, hasSearchWord } from "@flump/copy/help/search";
import { LEARN_GUIDES } from "@repo/ui/learn";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { Screen } from "../../components/Screen/Screen";
import { SearchField } from "../../components/SearchField/SearchField";
import { Text } from "../../components/Text/Text";
import { ToolList } from "../../components/ToolList/ToolList";
import type { ToolListProps } from "../../components/ToolList/ToolList";
import { helpRow } from "../../navigation/helpItems";
import { LEARN_DOMAIN_TONE, LEARN_ICON } from "../../navigation/learnItems";
import type { SearchPlace } from "../../navigation/searchPlaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Search.styles";

const MOST_IN_A_GROUP = 4;
const SPEAK_AFTER_MS = 900;

export interface SearchProps {
  places: ReadonlyArray<SearchPlace>;
  recent: ReadonlyArray<SearchPlace>;
  articles: ReadonlyArray<HelpArticle>;
  showGuides: boolean;
  onOpenPlace: (place: SearchPlace) => void;
  onOpenArticle: (id: string) => void;
  onOpenGuide: (slug: string) => void;
  onOpenTopic: (topic: HelpTopicKey) => void;
  onTellUs?: (typed: string) => void;
  onClose: () => void;
}

const placeRow = ({ key, title, under, icon }: SearchPlace) => ({
  slug: key,
  title,
  description: under === title ? undefined : under,
  icon,
  tone: "teal" as const,
});

const GUIDE_ROWS = LEARN_GUIDES.map((guide) => ({
  slug: guide.slug,
  title: guide.title,
  description: guide.description,
  icon: LEARN_ICON[guide.icon],
  tone: LEARN_DOMAIN_TONE[guide.domain],
}));

const searchGuides = createSearch(GUIDE_ROWS, ({ title, description }) => ({
  title,
  answer: description,
}));

function Group({
  heading,
  rows,
  onOpen,
  testID,
}: {
  heading: string;
  rows: ToolListProps["tools"];
  onOpen: (key: string) => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return rows.length === 0 ? null : (
    <View style={styles.group}>
      <Text
        accessibilityRole="header"
        textStyle="label.md"
        color="secondary"
        style={styles.heading}
      >
        {heading}
      </Text>
      <ToolList tools={rows} onOpen={onOpen} testID={testID} />
    </View>
  );
}

export function Search({
  places,
  recent,
  articles,
  showGuides,
  onOpenPlace,
  onOpenArticle,
  onOpenGuide,
  onOpenTopic,
  onTellUs,
  onClose,
}: SearchProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState("");
  const typed = hasSearchWord(text) ? text.trim() : "";
  const findPlaces = useMemo(
    () =>
      createSearch(places, ({ title, under, line, words, weight }) => ({
        title,
        words,
        weight,
        answer: line ?? under,
      })),
    [places],
  );
  const findArticles = useMemo(() => createHelpSearch(articles), [articles]);
  const found = {
    places: findPlaces(typed).slice(0, MOST_IN_A_GROUP),
    articles: findArticles(typed).slice(0, MOST_IN_A_GROUP),
    guides: showGuides ? searchGuides(typed).slice(0, MOST_IN_A_GROUP) : [],
  };
  const count = found.places.length + found.articles.length + found.guides.length;
  useEffect(() => {
    if (typed === "") {
      return;
    }
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(APP_SEARCH.found(count)),
      SPEAK_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [typed, count]);

  const openPlace = (from: ReadonlyArray<SearchPlace>) => (key: string) => {
    const place = from.find((item) => item.key === key);
    if (place) {
      onOpenPlace(place);
    }
  };
  const topicRows = HELP_TOPICS.filter(({ key }) =>
    articles.some((article) => article.topic === key),
  ).map((topic) => ({
    slug: topic.key,
    title: topic.title,
    description: topic.line,
    ...TOPIC_LOOK[topic.key],
  }));

  return (
    <Screen
      column="wide"
      testID="search"
      header={
        <View style={styles.bar}>
          <View style={styles.field}>
            <SearchField
              value={text}
              onChangeText={setText}
              label={APP_SEARCH.label}
              clearLabel={APP_SEARCH.clear}
              startsFocused
            />
          </View>
          <Button
            label={APP_SEARCH.cancel}
            variant="ghost"
            size="sm"
            testID="search-cancel"
            onPress={onClose}
          />
        </View>
      }
    >
      {typed === "" ? (
        <View style={styles.page}>
          <Group
            heading={APP_SEARCH.recent}
            rows={recent.map(placeRow)}
            onOpen={openPlace(recent)}
            testID="search-recent"
          />
          <Group
            heading={APP_SEARCH.first}
            rows={articles.filter(({ id }) => FIRST_ARTICLES.includes(id)).map(helpRow)}
            onOpen={onOpenArticle}
            testID="search-first"
          />
        </View>
      ) : count > 0 ? (
        <View style={styles.page}>
          <Group
            heading={APP_SEARCH.goTo}
            rows={found.places.map(placeRow)}
            onOpen={openPlace(found.places)}
            testID="search-place"
          />
          <Group
            heading={APP_SEARCH.help}
            rows={found.articles.map(helpRow)}
            onOpen={onOpenArticle}
            testID="search-help"
          />
          <Group
            heading={APP_SEARCH.guides}
            rows={found.guides}
            onOpen={onOpenGuide}
            testID="search-guide"
          />
        </View>
      ) : (
        <View style={styles.page}>
          <View style={styles.nothing} testID="search-nothing">
            <Text accessibilityRole="header" textStyle="heading.md">
              {APP_SEARCH.nothing(typed)}
            </Text>
            <Text color="secondary">{APP_SEARCH.nothingLine}</Text>
          </View>
          <Group
            heading={APP_SEARCH.topics}
            rows={topicRows}
            onOpen={(key) => {
              const topic = HELP_TOPICS.find((item) => item.key === key);
              if (topic) {
                onOpenTopic(topic.key);
              }
            }}
            testID="search-topic"
          />
          {onTellUs ? (
            <Card>
              <View style={styles.missing}>
                <Text accessibilityRole="header" textStyle="heading.sm">
                  {APP_SEARCH.missingTitle}
                </Text>
                <Text color="secondary">{APP_SEARCH.missingLine}</Text>
                <Button
                  label={APP_SEARCH.missingAction}
                  variant="outline"
                  accessibilityRole="link"
                  testID="search-tell-us"
                  onPress={() => onTellUs(typed)}
                />
              </View>
            </Card>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

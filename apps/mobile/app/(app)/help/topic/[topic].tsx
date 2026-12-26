import { HELP_TOPICS } from "@flump/copy/help/article";
import { Stack, useLocalSearchParams } from "expo-router";
import { AreaGate } from "../../../../src/navigation/areaGate";
import { openHelpArticle, useHelpArticles } from "../../../../src/navigation/helpPages";
import { useOpenTab } from "../../../../src/navigation/openTab";
import { HelpTopic } from "../../../../src/screens/HelpTopic/HelpTopic";
import { PageNotFound } from "../../../../src/screens/PageNotFound/PageNotFound";

export default function HelpTopicRoute() {
  const openTab = useOpenTab();
  const { topic: key } = useLocalSearchParams<{ topic: string }>();
  const topic = HELP_TOPICS.find((item) => item.key === key);
  const articles = useHelpArticles().filter((article) => article.topic === key);
  return (
    <AreaGate pageKey="search" stacked>
      <Stack.Screen options={{ title: topic?.title ?? "" }} />
      {topic && articles.length > 0 ? (
        <HelpTopic articles={articles} onOpenArticle={openHelpArticle} />
      ) : (
        <PageNotFound way="more" onGo={() => openTab("/more")} />
      )}
    </AreaGate>
  );
}

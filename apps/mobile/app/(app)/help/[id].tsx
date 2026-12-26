import { isHelpOpenTo } from "@flump/copy/help/articles";
import { Stack, useLocalSearchParams } from "expo-router";
import { Linking } from "react-native";
import { usePublicFeatures } from "../../../src/data/publicFeatures";
import { AreaGate } from "../../../src/navigation/areaGate";
import {
  openHelpArticle,
  useHelpArticles,
  useOpenHelpPage,
} from "../../../src/navigation/helpPages";
import { useOpenTab } from "../../../src/navigation/openTab";
import { useShell } from "../../../src/navigation/shell";
import { sitePage } from "../../../src/navigation/sitePage";
import { HelpAnswer } from "../../../src/screens/HelpAnswer/HelpAnswer";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

export default function HelpAnswerRoute() {
  const openTab = useOpenTab();
  const openPage = useOpenHelpPage();
  const shell = useShell();
  const { id } = useLocalSearchParams<{ id: string }>();
  const articles = useHelpArticles();
  const article = articles.find((item) => item.id === id);
  const everyone = usePublicFeatures(!shell.offline).data;
  const onSite =
    everyone?.includes("helpCentre") === true &&
    article !== undefined &&
    isHelpOpenTo(article, (key) => everyone.includes(key));
  return (
    <AreaGate pageKey="search" stacked>
      <Stack.Screen options={{ title: article?.title ?? "" }} />
      {article ? (
        <HelpAnswer
          article={article}
          related={articles.filter((item) => article.related.includes(item.id))}
          onOpenPage={openPage}
          onOpenArticle={openHelpArticle}
          onOpenWebsite={
            onSite
              ? () => void Linking.openURL(sitePage(shell.marketingOrigin, `/help/${article.id}`))
              : undefined
          }
        />
      ) : (
        <PageNotFound way="more" onGo={() => openTab("/more")} />
      )}
    </AreaGate>
  );
}

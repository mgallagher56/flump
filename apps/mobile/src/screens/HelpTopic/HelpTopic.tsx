import type { HelpArticle } from "@flump/copy/help/article";
import { Screen } from "../../components/Screen/Screen";
import { ToolList } from "../../components/ToolList/ToolList";
import { helpRow } from "../../navigation/helpItems";

export interface HelpTopicProps {
  articles: ReadonlyArray<HelpArticle>;
  onOpenArticle: (id: string) => void;
}

export function HelpTopic({ articles, onOpenArticle }: HelpTopicProps) {
  return (
    <Screen edges={["right", "bottom", "left"]} column="wide" testID="help-topic">
      <ToolList
        tools={articles.map((article) => ({ ...helpRow(article), description: undefined }))}
        onOpen={onOpenArticle}
        testID="help-topic-article"
      />
    </Screen>
  );
}

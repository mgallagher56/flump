import { LEARN_GUIDES, LEARN_INDEX_DESCRIPTION } from "@repo/ui/learn";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { ToolList } from "../../components/ToolList/ToolList";
import { LEARN_DOMAIN_TONE, LEARN_ICON } from "../../navigation/learnItems";

export interface LearnProps {
  /** Opens one guide in the app, by its slug. */
  onOpenGuide: (slug: string) => void;
}

/** Web's guides as the list's rows: the same words, web's tile colour and the app's glyph. */
const GUIDES = LEARN_GUIDES.map((guide) => ({
  slug: guide.slug,
  title: guide.title,
  description: guide.description,
  icon: LEARN_ICON[guide.icon],
  tone: LEARN_DOMAIN_TONE[guide.domain],
}));

/**
 * Money guides (`flump://page/learn`), as web's `/learn`: the line under the title (the header
 * carries web's title, "Money guides") and every guide in web's order as equal rows, the same row as
 * a calculator's, so no guide is featured (advice boundary R4). The words are web's own data
 * (`@repo/ui/learn`), so the two cannot drift. Nothing is read, so it shows the same offline.
 */
export function Learn({ onOpenGuide }: LearnProps) {
  return (
    <Screen edges={["right", "bottom", "left"]} column="wide" testID="learn">
      <Text color="secondary" testID="learn-description">
        {LEARN_INDEX_DESCRIPTION}
      </Text>
      <ToolList tools={GUIDES} onOpen={onOpenGuide} testID="learn-list" />
    </Screen>
  );
}

import { useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { PageGrid } from "../PageGrid/PageGrid";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ToolList.styles";

interface ToolListItem {
  readonly slug: string;
  readonly title: string;
  readonly description?: string;
  readonly icon: IconName;
  /** The tool's domain colour: debt apricot (never rose), mortgage teal, pay rose, tax violet. */
  readonly tone: IconTileTone;
}

/** Web's `ToolsGrid` is two across on the widest screens. */
const TOOL_GRID_COLUMNS = 2;

export interface ToolListProps {
  tools: ReadonlyArray<ToolListItem>;
  onOpen: (slug: string) => void;
  /** Each row's test id is `<testID>-<slug>`. Defaults to "tool-list". */
  testID?: string;
}

/**
 * Tools or guides, as web's `/tools` tiles in one column (E12 S14): each row a domain tile, the
 * tool's name and the line under it, and one control, the whole row, that opens it. The order is
 * the list's. From 150% text the tile stays at 40 points and the row aligns to the
 * top, so the name and line keep their width and the tile stays level with the name. On a wide page
 * (tablet plan, piece 3) each tool is a card of its own in a `PageGrid`, two across as web's
 * `ToolsGrid`.
 */
export function ToolList({ tools, onOpen, testID = "tool-list" }: ToolListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const { columns } = usePageLayout();
  const row = (tool: ToolListItem, divided: boolean, tile = false) => (
    <Pressable
      key={tool.slug}
      accessibilityRole="link"
      accessibilityLabel={tool.description ? `${tool.title}. ${tool.description}` : tool.title}
      testID={`${testID}-${tool.slug}`}
      style={({ pressed }) => [
        styles.row,
        stacked ? styles.rowStacked : null,
        divided ? styles.divided : null,
        tile ? styles.tile : null,
        pressed ? styles.pressed : null,
      ]}
      onPress={() => onOpen(tool.slug)}
    >
      <IconTile
        name={tool.icon}
        tone={tool.tone}
        growWithText={!stacked}
        testID={`${testID}-${tool.slug}-tile`}
      />
      <View style={styles.words}>
        <Text textStyle="body.md" style={styles.name} wholeWords>
          {tool.title}
        </Text>
        {tool.description ? (
          <Text textStyle="body.sm" color="secondary" wholeWords>
            {tool.description}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-right" size="sm" />
    </Pressable>
  );
  if (columns >= 2) {
    return (
      <PageGrid maxColumns={TOOL_GRID_COLUMNS} testID={testID}>
        {tools.map((tool) => (
          <Card key={tool.slug} padding="none" fillRows style={styles.tileCard}>
            {row(tool, false, true)}
          </Card>
        ))}
      </PageGrid>
    );
  }
  return (
    <Card padding="none" testID={testID}>
      {tools.map((tool, i) => row(tool, i > 0))}
    </Card>
  );
}

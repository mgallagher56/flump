import { useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ToolList.styles";

interface ToolListItem {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly icon: IconName;
  /** The tool's domain colour: debt apricot (never rose), mortgage teal, pay rose, tax violet. */
  readonly tone: IconTileTone;
}

export interface ToolListProps {
  tools: ReadonlyArray<ToolListItem>;
  onOpen: (slug: string) => void;
  /** Each row's test id is `<testID>-<slug>`. Defaults to "tool-list". */
  testID?: string;
}

/**
 * The calculators, as web's `/tools` tiles in one column (E12 S14): each row a domain tile, the
 * tool's name and the line under it, and one control, the whole row, that opens it. The order is
 * the list's, which is web's. From 150% text the tile stays at 40 points and the row aligns to the
 * top, so the name and line keep their width and the tile stays level with the name.
 */
export function ToolList({ tools, onOpen, testID = "tool-list" }: ToolListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  return (
    <Card padding="none" testID={testID}>
      {tools.map((tool, i) => (
        <Pressable
          key={tool.slug}
          accessibilityRole="link"
          accessibilityLabel={`${tool.title}. ${tool.description}`}
          testID={`${testID}-${tool.slug}`}
          style={({ pressed }) => [
            styles.row,
            stacked ? styles.rowStacked : null,
            i > 0 ? styles.divided : null,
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
            <Text textStyle="body.md" wholeWords>
              {tool.title}
            </Text>
            <Text textStyle="body.sm" color="secondary" wholeWords>
              {tool.description}
            </Text>
          </View>
          <Icon name="chevron-right" size="sm" />
        </Pressable>
      ))}
    </Card>
  );
}

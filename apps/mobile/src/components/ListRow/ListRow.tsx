import { useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileSize, IconTileTone } from "../IconTile/IconTile.styles";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ListRow.styles";

export interface ListRowProps {
  label: string;
  /** Left out where the list has no icons (the Settings list, E12 S9). */
  icon?: IconName;
  /**
   * A domain tile at the start of the row, in place of the plain icon (the redesign's rows). 40
   * points unless `size` says otherwise (the More list's 24 point stamps, as web's drawer rows).
   */
  tile?: { name: IconName; tone: IconTileTone; size?: IconTileSize };
  onPress: () => void;
  /** `link` for a row that opens a page (the default); `button` for an action such as Sign out. */
  accessibilityRole?: "link" | "button";
  /** The name a screen reader reads, where the label alone says too little ("Profile, Sam Taylor"). */
  accessibilityLabel?: string;
  /**
   * In a list that picks what a pane beside it shows (`ListDetailLayout`): true marks the row shown
   * and a screen reader says it is selected. Left out, the row is a plain row.
   */
  selected?: boolean;
  testID?: string;
}

/**
 * A row in a list of places, as a row of web's phone drawer: icon or the 40 point stamp tile, then
 * the label 12 points on, 16 points in from the edge, at least 48 high.
 * A row that opens a page ends in a chevron; an action does not.
 * At large text (150%+) the label stacks below the icon and chevron at the full row width, so long
 * labels have the room to wrap only between words on narrow screens.
 */
export function ListRow({
  label,
  icon,
  tile,
  onPress,
  accessibilityRole = "link",
  accessibilityLabel,
  selected,
  testID,
}: ListRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const leading = tile ? (
    <IconTile
      name={tile.name}
      tone={tile.tone}
      size={tile.size}
      growWithText={!stacked}
      testID={testID && `${testID}-tile`}
    />
  ) : icon ? (
    <Icon name={icon} />
  ) : null;
  const trailing =
    accessibilityRole === "link" ? (
      <View style={styles.end}>
        <Icon name="chevron-right" size="sm" testID="row-chevron" />
      </View>
    ) : null;
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        stacked ? styles.rowStacked : null,
        selected ? styles.selected : null,
        pressed ? (selected ? styles.selectedPressed : styles.pressed) : null,
      ]}
      onPress={onPress}
    >
      {stacked ? (
        <>
          {leading || trailing ? (
            <View style={styles.headerRow}>
              {leading}
              {trailing}
            </View>
          ) : null}
          <Text style={[styles.labelStacked, selected ? styles.labelSelected : null]} wholeWords>
            {label}
          </Text>
        </>
      ) : (
        <>
          {leading}
          <Text style={[styles.label, selected ? styles.labelSelected : null]} wholeWords>
            {label}
          </Text>
          {trailing}
        </>
      )}
    </Pressable>
  );
}

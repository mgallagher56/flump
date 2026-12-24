import { useMemo } from "react";
import type { ReactElement } from "react";
import { View } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileSize, IconTileTone } from "../IconTile/IconTile.styles";
import { Pressable } from "../Pressable/Pressable";
import { StatusBadge } from "../StatusBadge/StatusBadge";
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
  /** A picture at the start of the row, in place of the tile (the person's own, on More). */
  picture?: ReactElement;
  /** Quieter lines under the label, for example what a document is and its version. */
  details?: ReadonlyArray<string>;
  /** `danger` for a row that leads to deleting something. */
  tone?: "default" | "danger";
  /** The mark at the row's end. Defaults to a chevron on a link and nothing on a button. */
  end?: IconName;
  disabled?: boolean;
  /** The action is under way: announced, and presses are ignored until it clears. */
  busy?: boolean;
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
  /**
   * A short tag before the chevron, for example "Coming soon" on a page not open yet; at large text
   * it sits under the label.
   */
  badge?: string;
  testID?: string;
}

/**
 * A row in a list of places, as a row of web's phone drawer: icon or the 40 point stamp tile, then
 * the label 12 points on, 16 points in from the edge, at least 48 high.
 * A row that opens a page ends in a chevron; an action does not.
 * At large text (150%+) the label stacks below the icon and chevron at the full row width, so long
 * labels have the room to wrap only between words on narrow screens. With no icon or tile the label
 * stays on the chevron's line.
 */
export function ListRow({
  label,
  icon,
  tile,
  picture,
  details,
  tone = "default",
  onPress,
  accessibilityRole = "link",
  end = accessibilityRole === "link" ? "chevron-right" : undefined,
  disabled = false,
  busy = false,
  accessibilityLabel = details ? [label, ...details].join(", ") : undefined,
  selected,
  badge,
  testID,
}: ListRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const leading = picture ? (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {picture}
    </View>
  ) : tile ? (
    <IconTile
      name={tile.name}
      tone={tile.tone}
      size={tile.size}
      growWithText={!stacked}
      testID={testID && `${testID}-tile`}
    />
  ) : icon ? (
    <Icon name={icon} color={tone === "danger" ? "danger" : undefined} />
  ) : null;
  const badgeTag = badge ? (
    <StatusBadge label={badge} testID={testID && `${testID}-badge`} />
  ) : null;
  const mark = end ? (
    <Icon
      name={end}
      size="sm"
      // Sharing the label's line at large text, it stays small, so long words have the room.
      growWithText={!stacked || leading !== null}
      testID={end === "chevron-right" ? "row-chevron" : undefined}
    />
  ) : null;
  const words = (labelStyle: StyleProp<TextStyle>, wordsStyle: StyleProp<ViewStyle>) => {
    const name = (
      <Text
        color={tone === "danger" ? "danger" : undefined}
        style={[
          details ? styles.labelOverDetails : labelStyle,
          selected ? styles.labelSelected : null,
        ]}
        wholeWords
      >
        {label}
      </Text>
    );
    return details ? (
      <View style={wordsStyle}>
        {name}
        {details.map((line) => (
          <Text key={line} textStyle="body.sm" color="secondary" tabular>
            {line}
          </Text>
        ))}
      </View>
    ) : (
      name
    );
  };
  // In a row the tag sits before the chevron; stacked, it follows the label, so it is read after it.
  const trailing =
    mark || badgeTag ? (
      <View style={styles.end}>
        {badgeTag}
        {mark}
      </View>
    ) : null;
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
      disabled={disabled}
      busy={busy}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        disabled || busy ? styles.off : null,
        stacked ? styles.rowStacked : null,
        selected ? styles.selected : null,
        pressed ? (selected ? styles.selectedPressed : styles.pressed) : null,
      ]}
      onPress={onPress}
    >
      {stacked ? (
        <>
          {/* With nothing to lead the row, the label does: a chevron alone on the line above it
              reads as belonging to the row before (Settings, iPad device pass, 21 Dec 2026). */}
          <View
            style={[styles.headerRow, leading ? null : styles.headerRowLabel]}
            testID={testID && `${testID}-header`}
          >
            {leading ?? words(styles.label, styles.label)}
            {mark ? <View style={styles.end}>{mark}</View> : null}
          </View>
          {leading ? words(styles.labelStacked, styles.labelStacked) : null}
          {badgeTag ? <View style={styles.badgeStacked}>{badgeTag}</View> : null}
        </>
      ) : (
        <>
          {leading}
          {words(styles.label, styles.label)}
          {trailing}
        </>
      )}
    </Pressable>
  );
}

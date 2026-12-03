import { type Ref, useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider";
import { IconTile } from "../IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Text, type TextRef } from "../Text";
import { createStyles } from "./SectionHeader.styles";

export interface SectionHeaderProps {
  /** Sentence case, names the section: "Your debts". Read as a heading. */
  title: string;
  /** One line saying what the section is. Never a figure (figures belong in the section). */
  description?: string;
  /**
   * The leading stamp tile, decorative and hidden (the title names the section): the area's tone,
   * apricot for debt and never rose. Left out until a section's glyph is in the app's shapes.
   */
  tile?: { name: IconName; tone: IconTileTone };
  /** The heading, so another control can move focus to it ("Update your details"). */
  headingRef?: Ref<TextRef>;
  testID?: string;
}

/**
 * Opens a section on a screen, as web's `SectionHeader` (E17 5A, W1 2.14): the stamp tile, then the
 * title over one line of description, on a 2 point rule in `border.section`, so each section reads
 * as its own block. The tile sits at the top, so a description that wraps does not centre it.
 */
export function SectionHeader({
  title,
  description,
  tile,
  headingRef,
  testID = "section-header",
}: SectionHeaderProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      {tile ? <IconTile name={tile.name} tone={tile.tone} testID={`${testID}-tile`} /> : null}
      <View style={styles.text}>
        <Text ref={headingRef} accessibilityRole="header" textStyle="heading.md">
          {title}
        </Text>
        {description ? (
          <Text textStyle="body.sm" color="secondary">
            {description}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

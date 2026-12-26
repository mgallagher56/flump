import { useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { MAX_ICON_SCALE } from "../Icon/Icon.styles";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./SectionHeader.styles";

/** Hidden from a screen reader, as `ChartFigure`'s `SAID_BY_CHART`. */
const SAID_ELSEWHERE = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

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
  /**
   * The description is also said by a control below (a chart's spoken name carries it): drawn, but
   * a screen reader skips it here so it is heard once. The account page's joint sentence.
   */
  descriptionSaidElsewhere?: boolean;
  action?: ReactNode;
  /** The heading, so another control can move focus to it ("Update your details"). */
  headingRef?: Ref<TextRef>;
  testID?: string;
}

/**
 * Opens a section on a screen, as web's `SectionHeader` (E17 5A, W1 2.14): the stamp tile, then the
 * title over one line of description, on a 2 point rule in `border.section`, so each section reads
 * as its own block. The tile sits at the top, so a description that wraps does not centre it; the title is
 * centred on the tile, with or without a description.
 */
export function SectionHeader({
  title,
  description,
  tile,
  descriptionSaidElsewhere = false,
  action,
  headingRef,
  testID = "section-header",
}: SectionHeaderProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // At large text the stamp keeps its size, so the words have the width (as `ListRow`).
  const largeText = useLargeText();
  const textScale = useTextScale();
  // The tile's side, as `IconTile` works it out: the title line is shorter, so the title is centred
  // in a box this tall and sits level with the tile over a description too.
  const tileSide = largeText
    ? 40
    : Math.round(40 * Math.min(Math.max(textScale, 1), MAX_ICON_SCALE));
  return (
    <View style={styles.base} testID={testID}>
      {tile ? (
        <IconTile
          name={tile.name}
          tone={tile.tone}
          growWithText={!largeText}
          testID={`${testID}-tile`}
        />
      ) : null}
      <View
        style={[
          styles.body,
          largeText ? styles.bodyLarge : null,
          description ? null : styles.textAlone,
        ]}
      >
        <View
          key={largeText ? "stacked" : "beside"}
          style={[
            action && !description ? styles.textBesideAction : styles.text,
            description ? null : styles.textAlone,
            largeText ? styles.textLarge : null,
          ]}
        >
          <View style={tile ? { minHeight: tileSide, justifyContent: "center" } : undefined}>
            <Text ref={headingRef} accessibilityRole="header" textStyle="heading.md">
              {title}
            </Text>
          </View>
          {description ? (
            <Text
              textStyle="body.sm"
              color="secondary"
              testID={`${testID}-description`}
              {...(descriptionSaidElsewhere ? SAID_ELSEWHERE : {})}
            >
              {description}
            </Text>
          ) : null}
        </View>
        {action ? (
          <View style={[styles.action, largeText ? styles.actionLarge : null]}>{action}</View>
        ) : null}
      </View>
    </View>
  );
}

import { useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { View } from "react-native";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./IntroPoints.styles";

export interface IntroPointsProps {
  /** The chip above the heading: the area's or section's name with its stamp. */
  chip?: { readonly label: string; readonly tile: IntroTile } | null;
  heading: string;
  /**
   * The heading is read as a heading (the default). Off where a sheet's own title already says the
   * same words, so they are read once.
   */
  headingRole?: "header" | "none";
  /** For moving screen reader focus to the heading (the tour's next screen). */
  headingRef?: Ref<TextRef>;
  points: ReadonlyArray<string>;
  /** Anything above the chip, such as the tour's step counter. */
  before?: ReactNode;
  testID?: string;
}

/**
 * The intro's words (web's `IntroPoints`): an area chip, the heading and the ticked points (two or
 * three). The chip's stamp and the ticks are decorative; the words carry it all.
 */
export function IntroPoints({
  chip,
  heading,
  headingRole = "header",
  headingRef,
  points,
  before,
  testID,
}: IntroPointsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.root} testID={testID}>
      {before}
      {chip ? (
        <View style={styles.chip} testID={testID && `${testID}-chip`}>
          <IconTile name={chip.tile.name} tone={chip.tile.tone} size={24} />
          <Text textStyle="label.md" style={styles.chipLabel}>
            {chip.label}
          </Text>
        </View>
      ) : null}
      <Text
        ref={headingRef}
        textStyle="heading.lg"
        wholeWords
        accessibilityRole={headingRole === "header" ? "header" : undefined}
        accessibilityElementsHidden={headingRole === "none"}
        importantForAccessibility={headingRole === "none" ? "no-hide-descendants" : undefined}
      >
        {heading}
      </Text>
      <View style={styles.list}>
        {points.map((point) => (
          <View key={point} style={styles.point}>
            <Icon name="circle-check" size="sm" color="primary" />
            <Text style={styles.pointText}>{point}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

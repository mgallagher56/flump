import { useMemo } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import { usePlainSurfaces, usePlainSurfacesUnanswered } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { OrbBand } from "../OrbBand/OrbBand";
import type { TitleBubbles } from "../OrbCluster/pageBubbles";
import { OrbGroup } from "../OrbGroup/OrbGroup";
import type { OrbArea } from "../OrbGroup/OrbGroup.styles";
import { Text } from "../Text/Text";
import { createStyles } from "./PageTitle.styles";

export interface PageTitleProps {
  /** The page's name, at web's `pageTitle` size. It wraps at large text rather than clip. */
  title: string;
  /** The page's area, where its orbs are drawn in the title's top right corner. */
  orbArea?: OrbArea;
  /** Larger orbs that run past the block to the edge of the page; without them, the small group. */
  bubbles?: TitleBubbles;
  /**
   * A larger title under a band of still orbs (`OrbBand`), in place of the area's orbs. At large
   * text it is the ordinary title, with no orbs.
   */
  large?: boolean;
  /** The title has scrolled out of sight, so its orbs hold their place. */
  outOfSight?: boolean;
  /** Where the block sits: its space, set by the header or the page that draws it. */
  style?: StyleProp<ViewStyle>;
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
}

/**
 * A page's name with its area's orbs beside it. The header hands it to the page (`Screen`), which
 * draws it first in its content so that it scrolls away; where there are no buttons to leave in the
 * header, the header (`AppHeader`) keeps it.
 */
export function PageTitle({
  title,
  orbArea,
  bubbles,
  large = false,
  outOfSight = false,
  style,
  onLayout,
  testID = "page-title-block",
}: PageTitleProps) {
  const theme = useTheme();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme, textScale), [theme, textScale]);
  const unanswered = usePlainSurfacesUnanswered();
  const noBand = usePlainSurfaces() && !unanswered;
  const largeText = useLargeText();
  if (large) {
    return (
      <View testID={testID} style={style} onLayout={onLayout}>
        <OrbBand testID="header-orbs" />
        <Text
          accessibilityRole="header"
          textStyle="pageTitle"
          style={largeText ? null : [styles.large, noBand ? null : styles.underBand]}
          testID="page-title"
        >
          {title}
        </Text>
      </View>
    );
  }
  return (
    <View
      testID={testID}
      style={[orbArea && !bubbles ? styles.withOrbs : null, style]}
      onLayout={onLayout}
    >
      <Text
        accessibilityRole="header"
        textStyle="pageTitle"
        style={
          orbArea ? [styles.besideOrbs, bubbles ? { paddingRight: bubbles.room } : null] : null
        }
        testID="page-title"
      >
        {title}
      </Text>
      {orbArea ? (
        <OrbGroup
          area={orbArea}
          outOfSight={outOfSight}
          slots={bubbles?.slots}
          testID="header-orbs"
        />
      ) : null}
    </View>
  );
}

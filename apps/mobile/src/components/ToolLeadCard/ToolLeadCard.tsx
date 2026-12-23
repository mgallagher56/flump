import type { DocumentScene } from "@repo/ui/illustration-data";
import { useMemo } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";
import type { ToolTint } from "../../navigation/toolGroups";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { DocumentPicture } from "../DocumentPicture/DocumentPicture";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles, leadCardLayout, TINT_FILL, TINT_STRENGTH } from "./ToolLeadCard.styles";

export interface ToolLeadCardProps {
  title: string;
  description: string;
  picture: DocumentScene;
  tint: ToolTint;
  onPress: () => void;
  testID?: string;
}

/**
 * The calculator a section opens with: its name over an example document on a soft wash of colour.
 * On a wide card the two stand side by side.
 * The whole card is one link; the round arrow only marks it as one. At large text the arrow and
 * picture go, so the words have the card.
 */
export function ToolLeadCard({
  title,
  description,
  picture,
  tint,
  onPress,
  testID = "tool-lead-card",
}: ToolLeadCardProps) {
  const theme = useTheme();
  const largeText = useLargeText();
  const { beside, pictureWidth } = leadCardLayout(usePageLayout().contentWidth, useTextScale());
  const styles = useMemo(() => createStyles(theme, pictureWidth), [theme, pictureWidth]);
  const arrow = (place: ViewStyle) =>
    largeText ? null : (
      <View style={[styles.arrow, place]} testID={`${testID}-arrow`}>
        <Icon name="chevron-right" size="sm" color="primary" />
      </View>
    );
  return (
    <Card padding="none" grain="none">
      <View
        testID={`${testID}-tint`}
        pointerEvents="none"
        style={[
          styles.tint,
          {
            backgroundColor: theme.colors[TINT_FILL[tint]],
            opacity: TINT_STRENGTH[theme.scheme],
          },
        ]}
      />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${title}. ${description}`}
        testID={testID}
        style={({ pressed }) => [
          styles.link,
          beside ? styles.linkBeside : null,
          pressed ? styles.pressed : null,
        ]}
        onPress={onPress}
      >
        <View
          style={[
            styles.words,
            beside ? styles.wordsBeside : null,
            largeText ? styles.wordsAlone : null,
          ]}
        >
          <View style={styles.top}>
            <Text textStyle="heading.lg" style={styles.title}>
              {title}
            </Text>
            {beside ? null : arrow(styles.arrowBesideTitle)}
          </View>
          <Text textStyle="body.sm" wholeWords style={beside ? styles.lineOverArrow : null}>
            {description}
          </Text>
          {beside ? arrow(styles.arrowAtFoot) : null}
        </View>
        {largeText ? null : (
          <View
            style={[styles.picture, beside ? styles.pictureBeside : null]}
            testID={`${testID}-picture`}
          >
            <DocumentPicture scene={picture} size="xl" />
          </View>
        )}
      </Pressable>
    </Card>
  );
}

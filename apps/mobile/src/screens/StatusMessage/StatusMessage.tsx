import { useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { Image, View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { Card } from "../../components/Card/Card";
import { FlumpLogo } from "../../components/FlumpLogo/FlumpLogo";
import { ORB_IMAGES } from "../../components/OrbGroup/OrbGroup.styles";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./StatusMessage.styles";

export interface StatusMessageProps {
  heading: string;
  /** Takes the heading, so a screen reader can be moved to it when the card changes in place. */
  headingRef?: Ref<TextRef>;
  body?: string;
  /** The way on: one or two buttons, inside the card. */
  children?: ReactNode;
  /** What sits under the card: quiet data rows and the way out. */
  after?: ReactNode;
  /** Safe-area edges to pad; a screen under a header and above the tab bar pads only the sides. */
  edges?: ReadonlyArray<Edge>;
  /**
   * What heads the card. Left out, the logo. A still picture takes its place on a screen under
   * the app's header, which already shows where you are (web's error card: the picture, never the
   * logo); `null` heads the card with its words alone. Decorative.
   */
  illustration?: ReactNode;
  /** Above the card: a decorative panel (the terms screen's welcome panel). */
  before?: ReactNode;
  testID?: string;
}

/** The card's one still orb (A4: one still orb on the error card), gone where the grain goes. */
function StillOrb() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = usePlainSurfaces();
  if (plain) {
    return null;
  }
  return (
    <View
      style={styles.orb}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="status-orb"
    >
      <Image source={ORB_IMAGES.sky[theme.scheme]} resizeMode="stretch" style={styles.orbPicture} />
    </View>
  );
}

/**
 * The shared layout of the signed-in placeholder and the sign-in status screens, as web's error
 * card (`RouteErrorState`): the heading, the words and the way on in one card with a still orb in
 * its corner, centred on the screen. Words and behaviour are each screen's own.
 */
export function StatusMessage({
  heading,
  headingRef,
  body,
  children,
  after,
  edges,
  illustration,
  before,
  testID,
}: StatusMessageProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen centred edges={edges} testID={testID}>
      <View style={styles.stack}>
        {before}
        <Card style={styles.card} testID="status-card">
          <StillOrb />
          <View style={styles.content}>
            {illustration === undefined ? <FlumpLogo size="md" /> : illustration}
            <Text
              accessibilityRole="header"
              textStyle="heading.lg"
              style={styles.heading}
              ref={headingRef}
            >
              {heading}
            </Text>
            {body ? (
              <Text textStyle="body.md" color="secondary">
                {body}
              </Text>
            ) : null}
            {children ? <View style={styles.actions}>{children}</View> : null}
          </View>
        </Card>
        {after ? <View style={styles.after}>{after}</View> : null}
      </View>
    </Screen>
  );
}

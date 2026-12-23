import { useMemo } from "react";
import { Image, useWindowDimensions, View } from "react-native";
import { usePageLayout } from "../../theme/pageColumn";
import { usePlainSurfaces, usePlainSurfacesUnanswered } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { ORB_IMAGES, slotLayout } from "../OrbGroup/OrbGroup.styles";
import { BAND_ORBS, createStyles, orbBandScale, scaledOrb } from "./OrbBand.styles";

export interface OrbBandProps {
  testID?: string;
}

/**
 * Four large, still orbs in a band of their own over a page's large heading, never behind its words
 * (`OrbGroup` is the small group beside a title). It grows with the page (`orbBandScale`).
 * Decoration only: hidden from screen readers, and gone where the grain goes (`usePlainSurfaces`)
 * and at large text, where the words need the room.
 */
export function OrbBand({ testID = "orb-band" }: OrbBandProps) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const scale = orbBandScale(usePageLayout().contentWidth, height);
  const styles = useMemo(() => createStyles(theme, scale), [theme, scale]);
  const plain = usePlainSurfaces();
  const unanswered = usePlainSurfacesUnanswered();
  const large = useLargeText();
  if (large || (plain && !unanswered)) {
    return null;
  }
  if (plain) {
    // The band's room, held while the phone's settings are read, so the heading does not move.
    return <View style={styles.band} testID={`${testID}-room`} />;
  }
  return (
    <View
      style={styles.band}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {BAND_ORBS.map((orb) => {
        const { box, picture } = slotLayout(scaledOrb(orb, scale));
        return (
          <View key={orb.tone} style={[styles.orb, box]}>
            <Image
              source={ORB_IMAGES[orb.tone][theme.scheme]}
              resizeMode="stretch"
              style={[styles.picture, picture]}
            />
          </View>
        );
      })}
    </View>
  );
}

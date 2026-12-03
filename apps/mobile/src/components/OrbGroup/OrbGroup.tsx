import { useMemo } from "react";
import { Image, View } from "react-native";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider";
import {
  createStyles,
  ORB_IMAGES,
  ORB_SLOTS,
  ORB_TONES_BY_AREA,
  showsOrbs,
  slotLayout,
} from "./OrbGroup.styles";
import type { OrbArea } from "./OrbGroup.styles";

export interface OrbGroupProps {
  /** The screen's area: picks each slot's tone (web's `ORB_TONES_BY_AREA`). */
  area: OrbArea;
  testID?: string;
}

/**
 * The page title's orbs (A4, G6; web's `OrbGroup` and `OrbImage`, spec 4): three on a phone, top
 * right beside the title, each W1's orb image for the area's tone and the theme. Decoration only:
 * no touches, hidden from screen readers, and gone under Reduce transparency, Increase contrast
 * and High contrast text, as the grain is (`usePlainSurfaces`). They rest: web's drift is not built here. Nothing in Settings.
 */
export function OrbGroup({ area, testID = "orb-group" }: OrbGroupProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = usePlainSurfaces();
  if (plain || !showsOrbs(area)) {
    return null;
  }
  const tones = ORB_TONES_BY_AREA[area];
  return (
    <View
      testID={testID}
      style={styles.group}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ORB_SLOTS.map((slot, index) => {
        const tone = tones[index] ?? tones[0];
        const { box, picture } = slotLayout(slot);
        return (
          <View key={index} testID={`${testID}-${index + 1}`} style={[styles.orb, box]}>
            <Image
              source={ORB_IMAGES[tone][theme.scheme]}
              resizeMode="stretch"
              style={[styles.image, picture]}
            />
          </View>
        );
      })}
    </View>
  );
}

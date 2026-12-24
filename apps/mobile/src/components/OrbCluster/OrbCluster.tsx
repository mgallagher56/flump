import { useMemo } from "react";
import { Image, View } from "react-native";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { slotLayout } from "../OrbGroup/OrbGroup.styles";
import { createStyles, orbSource } from "./OrbCluster.styles";
import type { ClusterOrb } from "./OrbCluster.styles";

/** Whether large orbs show: not where the grain goes, nor at large text, where words need the room. */
export function useShowsOrbs(): boolean {
  const plain = usePlainSurfaces();
  const large = useLargeText();
  return !plain && !large;
}

export interface OrbClusterProps {
  orbs: ReadonlyArray<ClusterOrb>;
  /** The width the orbs are placed across, in points. */
  width: number;
  /** Fainter, for orbs behind a document with sample figures (AT3). */
  behindFigures?: boolean;
  testID?: string;
}

/** Large, still orbs over the whole of the box around them. Decoration only. */
export function OrbCluster({
  orbs,
  width,
  behindFigures = false,
  testID = "orb-cluster",
}: OrbClusterProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const shows = useShowsOrbs();
  if (!shows) {
    return null;
  }
  return (
    <View
      style={[styles.cluster, behindFigures ? styles.behindFigures : null]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {orbs.map((orb, index) => {
        const { box, picture } = slotLayout({
          size: orb.size,
          right: width - orb.x - orb.size / 2,
          top: orb.y - orb.size / 2,
        });
        return (
          <View key={index} style={[styles.orb, box]}>
            <Image
              source={orbSource(orb, theme.scheme)}
              resizeMode="stretch"
              style={[styles.image, picture]}
            />
          </View>
        );
      })}
    </View>
  );
}

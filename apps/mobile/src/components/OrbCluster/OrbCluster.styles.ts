import { StyleSheet } from "react-native";
import type { ImageSourcePropType } from "react-native";
import skyDark from "../../../assets/orbs/sky-dark.webp";
import skyLight from "../../../assets/orbs/sky-light.webp";
import tealDark from "../../../assets/orbs/teal-dark.webp";
import tealLight from "../../../assets/orbs/teal-light.webp";
import violetDark from "../../../assets/orbs/violet-dark.webp";
import violetLight from "../../../assets/orbs/violet-light.webp";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { ORB_IMAGES } from "../OrbGroup/OrbGroup.styles";
import type { OrbTone } from "../OrbGroup/OrbGroup.styles";

/** One orb: its tone, its size and its centre, in points from the cluster's top left. */
export interface ClusterOrb {
  readonly tone: OrbTone;
  readonly size: number;
  readonly x: number;
  readonly y: number;
}

/** The orbs drawn from the larger files, by tone (`generate-app-orbs.ts large`). */
const LARGE_ORB_IMAGES: Partial<Record<OrbTone, Record<Theme["scheme"], ImageSourcePropType>>> = {
  teal: {
    light: tealLight,
    dark: tealDark,
  },
  sky: {
    light: skyLight,
    dark: skyDark,
  },
  violet: {
    light: violetLight,
    dark: violetDark,
  },
};

/** The widest orb, in points, that the 256 pixel files still draw sharply at three pixels a point. */
export const SMALL_FILE_MAX = 60;

export const orbSource = (
  { tone, size }: Pick<ClusterOrb, "tone" | "size">,
  scheme: Theme["scheme"],
) => ((size > SMALL_FILE_MAX ? LARGE_ORB_IMAGES[tone] : undefined) ?? ORB_IMAGES[tone])[scheme];

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    cluster: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    quiet: { opacity: 0.6 },
    orb: { position: "absolute", overflow: "hidden" },
    image: { position: "absolute" },
  });

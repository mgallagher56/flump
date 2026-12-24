import type { StepId } from "@flump/finance-engine/onboarding";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { ClusterOrb } from "../OrbCluster/OrbCluster.styles";

/** From this much room over the words the orbs stand there, large; with less, small beside them. */
const TALL = 160;
export const isTall = (height: number, words: number): boolean => height - words >= TALL;

/** The large drawing's box, in points, that is scaled to the room over the words. */
const GRID = { width: 320, height: 190 } as const;
const LARGEST = 1.75;
/** Where the cluster's middle sits across the page: right of centre, over the words' end. */
const MIDDLE = 0.62;
/** The width the words leave for small orbs beside them. */
const BESIDE = 112;

/** Each step's orbs from the middle of the large drawing. */
const LARGE: Readonly<Record<StepId, ReadonlyArray<ClusterOrb>>> = {
  income: [
    { tone: "teal", size: 170, x: 0, y: 8 },
    { tone: "violet", size: 62, x: -122, y: -34 },
    { tone: "sky", size: 30, x: -92, y: 52 },
  ],
  housing: [
    { tone: "teal", size: 150, x: 14, y: 16 },
    { tone: "sky", size: 82, x: -96, y: -22 },
    { tone: "violet", size: 30, x: -112, y: 62 },
  ],
  savings: [
    { tone: "sky", size: 170, x: 4, y: 6 },
    { tone: "teal", size: 60, x: -122, y: 34 },
    { tone: "violet", size: 28, x: -104, y: -46 },
  ],
  review: [
    { tone: "teal", size: 140, x: 18, y: 16 },
    { tone: "violet", size: 72, x: -86, y: -34 },
    { tone: "sky", size: 44, x: -104, y: 46 },
  ],
};

/** The same orbs small, from the top right corner, clear of the words. */
const SMALL: Readonly<Record<StepId, ReadonlyArray<ClusterOrb>>> = {
  income: [
    { tone: "teal", size: 84, x: -34, y: 48 },
    { tone: "violet", size: 26, x: -92, y: 16 },
  ],
  housing: [
    { tone: "teal", size: 72, x: -30, y: 62 },
    { tone: "sky", size: 38, x: -86, y: 26 },
    { tone: "violet", size: 16, x: -40, y: 12 },
  ],
  savings: [
    { tone: "sky", size: 84, x: -34, y: 48 },
    { tone: "teal", size: 26, x: -92, y: 18 },
  ],
  review: [
    { tone: "teal", size: 66, x: -28, y: 62 },
    { tone: "violet", size: 30, x: -84, y: 24 },
    { tone: "sky", size: 18, x: -44, y: 14 },
  ],
};

/** A step's orbs, placed in the heading: `words` is the height its title and line take at its foot. */
export function headingOrbs(
  step: StepId,
  room: { width: number; height: number },
  words: number,
): Array<ClusterOrb> {
  if (!isTall(room.height, words)) {
    return SMALL[step].map((orb) => ({ ...orb, x: room.width + orb.x }));
  }
  const height = room.height - words;
  const scale = Math.min(height / GRID.height, room.width / GRID.width, LARGEST);
  return LARGE[step].map(({ tone, size, x, y }) => ({
    tone,
    size: size * scale,
    x: room.width * MIDDLE + x * scale,
    y: height / 2 + y * scale,
  }));
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { flexGrow: 1 },
    baseTall: { justifyContent: "flex-end" },
    words: { gap: theme.spacing["1"], paddingBottom: theme.spacing["2"] },
    wordsBeside: { paddingRight: BESIDE },
  });

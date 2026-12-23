import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { OrbTone } from "../OrbGroup/OrbGroup.styles";

export const ORB_BAND_HEIGHT = 116;

/** The page's content width the sizes here are drawn for: a 390 point phone inside its gutters. */
const DRAWN_FOR = 358;
/** Up to a column of 560, the widest a way-in screen runs (`WAY_IN_COLUMN`). */
const LARGEST = 560 / DRAWN_FOR;
/** A short window (a phone on its side) keeps the drawn size: at most this share of its height. */
const HEIGHT_SHARE = 0.2;

/**
 * How much larger than drawn the band is on this page. The orbs grow with the page, or a wide one
 * (a phone set to show more on its screen is about 600 points across) has them in its right half
 * and nothing in its left. Never smaller than drawn: they fit a 320 point phone.
 */
export function orbBandScale(contentWidth: number, windowHeight: number): number {
  const byWidth = Math.min(contentWidth / DRAWN_FOR, LARGEST);
  return Math.max(1, Math.min(byWidth, (windowHeight * HEIGHT_SHARE) / ORB_BAND_HEIGHT));
}

/** One orb at the band's scale, in whole points. */
export const scaledOrb = (orb: { size: number; right: number; top: number }, scale: number) => ({
  size: Math.round(orb.size * scale),
  right: Math.round(orb.right * scale),
  top: Math.round(orb.top * scale),
});

/** The four orbs, large to small, in points from the band's right and top edges. */
export const BAND_ORBS = [
  { tone: "teal", size: 108, right: 32, top: 0 },
  { tone: "sky", size: 52, right: 172, top: 24 },
  { tone: "violet", size: 40, right: 0, top: 76 },
  { tone: "rose", size: 26, right: 248, top: 58 },
] as const satisfies ReadonlyArray<{ tone: OrbTone; size: number; right: number; top: number }>;

export const createStyles = (_theme: Theme, scale: number) =>
  StyleSheet.create({
    band: { height: Math.round(ORB_BAND_HEIGHT * scale) },
    // Round and clipped: the image is transparent past the glass, so the round clip draws the edge.
    orb: { position: "absolute", overflow: "hidden" },
    picture: { position: "absolute" },
  });

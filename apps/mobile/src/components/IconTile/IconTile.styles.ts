import type { ColorKey, NativeGradient } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The redesign's tile tones (spec 3.1; web's W1 `IconTile`): one per area of the app. */
export type IconTileTone =
  | "teal"
  | "sage"
  | "apricot"
  | "violet"
  | "rose"
  | "sky"
  | "slate"
  | "accent"
  | "neutral"
  | "secondary";

/** The stamp sheet's sizes: 40 is the app tile, 32 the bottom bar seal. */
export type IconTileSize = 16 | 20 | 24 | 32 | 40;

/**
 * The stamp's ink per tone (spec table 3.1): the chart series, debt apricot and never rose. Neutral
 * takes `primary`, the stamp sheet's neutral; the page's area ink comes with the screens.
 * Violet (chart.series4) and rose (chart.series5) are allowed here by the orb colour check's entry
 * for this file (scripts/lib/orbColours.ts, STYLE-GUIDE 2.7 MC1), as on web's IconTile.
 */
export const TONE_INK = {
  teal: "chart.series1",
  sage: "chart.series2",
  apricot: "chart.series3",
  violet: "chart.series4",
  rose: "chart.series5",
  sky: "chart.series6",
  slate: "chart.other",
  accent: "chart.accounts",
  neutral: "primary",
  /** The bottom bar's resting seals (spec 2.12): web draws them in the item's text.secondary. */
  secondary: "text.secondary",
} as const satisfies Record<IconTileTone, ColorKey>;

/**
 * The full stamp's geometry for a side W (spec 3.2, round four): the ring's band from 0.431W to
 * 0.445W out, in the ink at 40% in light and 50% in Midnight; the glyph drawn at 0.84 of its size
 * with a 2.1 stroke on lucide's 24 grid.
 */
export const STAMP_RING = { inner: 0.431, outer: 0.445 } as const;
export const RING_OPACITY = { light: 0.4, dark: 0.5 } as const satisfies Record<
  Theme["scheme"],
  number
>;
export const STAMP_GLYPH_SCALE = 0.84;

/**
 * Where the full stamp's paper reaches `material.stamp.paper`: web's `gradients.stampSeal` paper
 * layer is `gradients.stampDisc` with this stop in place of 0.72. The seal itself is not in the
 * native theme (its ring is the glyph's ink, `currentColor`, which no token can hold), so the seal
 * takes the disc's generated centre, radius and colours and only this stop is written here.
 */
const SEAL_PAPER_STOP = 0.7;

/** `gradients.stampDisc` with the seal's paper stop: the full stamp's paper. */
export function sealPaper(disc: NativeGradient): NativeGradient {
  const last = disc.stops.length - 1;
  return {
    ...disc,
    stops: disc.stops.map((stop, i) => (i === last ? { ...stop, offset: SEAL_PAPER_STOP } : stop)),
  };
}
export const STAMP_GLYPH_STROKE = 2.1;

/**
 * The glyph's size in a stamp (the stamp sheet's rule, spec 3.3; web's `stampGlyphPx`): the app
 * tile's 20, round(size x 0.78) at 16 and 20, round(size x 0.58) from 24.
 */
export const stampGlyphSize = (size: IconTileSize): number => {
  if (size === 40) {
    return 20;
  }
  return Math.round(size * (size <= 20 ? 0.78 : 0.58));
};

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** The round seal with its rim, press and drop (`shadows.stamp`). */
    seal: { borderRadius: theme.radii.full, boxShadow: theme.shadows.stamp },
  });

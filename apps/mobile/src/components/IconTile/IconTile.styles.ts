import type { ColorKey } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

/** The redesign's tile tones (spec 3.1; web's W1 `IconTile`): one per area of the app. */
export type IconTileTone =
  | "teal"
  | "sage"
  | "apricot"
  | "violet"
  | "rose"
  | "sky"
  | "accent"
  | "neutral"
  | "secondary";

/** The stamp sheet's sizes: 40 is the app tile, 32 the bottom bar seal. */
export type IconTileSize = 16 | 20 | 24 | 32 | 40;

/**
 * The stamp's ink per tone (spec table 3.1): the chart series, debt apricot and never rose. Neutral
 * takes `primary`, the stamp sheet's neutral; the page's area ink comes with the screens.
 *
 * Violet (chart.series4) and rose (chart.series5) are the orb's only on mobile: the orb colour check
 * (scripts/lib/orbColours.ts, STYLE-GUIDE 2.7 MC1) allows them in web's IconTile but not here, and
 * an entry needs sign-off. Until then those two tones draw in the neutral ink; the props stay.
 */
export const TONE_INK = {
  teal: "chart.series1",
  sage: "chart.series2",
  apricot: "chart.series3",
  violet: "primary",
  rose: "primary",
  sky: "chart.series6",
  accent: "accent",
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
export const STAMP_GLYPH_STROKE = 2.1;

/**
 * The glyph's size in a stamp (the stamp sheet's rule, spec 3.3; web's `stampGlyphPx`): the app
 * tile's 20, round(size x 0.78) at 16 and 20, round(size x 0.58) from 24.
 */
export const stampGlyphSize = (size: IconTileSize): number => {
  if (size === 40) return 20;
  return Math.round(size * (size <= 20 ? 0.78 : 0.58));
};

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /**
     * The round seal with its rim, press and drop: web's `shadows.stamp` (packages/tokens
     * gradients.ts), composed from the same material.stamp colours because the native token set has
     * no stamp shadows.
     */
    seal: {
      borderRadius: theme.radii.full,
      boxShadow: [
        `inset 0 1px 0 0 ${theme.colors["material.stamp.edge"]}`,
        `inset 0 -2px 3px 0 ${theme.colors["material.stamp.press"]}`,
        `0 1px 2px 0 ${theme.colors["material.stamp.shade"]}`,
      ].join(", "),
    },
  });

import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";
import type { IconColor } from "../Icon/Icon.styles";

/** The redesign's tile tones (web's W1 `IconTile`): apricot for debt, teal for the mortgage. */
export type IconTileTone =
  | "teal"
  | "sage"
  | "apricot"
  | "violet"
  | "rose"
  | "sky"
  | "accent"
  | "neutral";

export type IconTileSize = 16 | 20 | 24 | 32 | 40;

/**
 * The glyph's colour for each tone, from the icon's domain colours. Never a status token. Violet
 * and rose are the orb's only today (STYLE-GUIDE 2.7 MC1), so those two tones draw as neutral
 * until the redesign's tile tokens land; the props stay the same.
 */
export const GLYPH_COLOR = {
  teal: "teal",
  sage: "sage",
  apricot: "apricot",
  violet: "secondary",
  rose: "secondary",
  sky: "sky",
  accent: "decor",
  neutral: "secondary",
} as const satisfies Record<IconTileTone, IconColor>;

/** The glyph is half the tile, so it sits in the circle with room around it. */
export const glyphSize = (size: IconTileSize): number => size / 2;

/**
 * Today's tile: a circle on the domain tint with the glyph in the domain colour. The redesign's
 * tiles replace this drawing with their own tokens; the props stay the same.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignItems: "center", justifyContent: "center", borderRadius: theme.radii.full },
    teal: { backgroundColor: theme.colors["surface.tint.teal"] },
    sage: { backgroundColor: theme.colors["surface.tint.sage"] },
    apricot: { backgroundColor: theme.colors["surface.tint.apricot"] },
    // Neutral for now: violet and rose tints are the orb's only (STYLE-GUIDE 2.7 MC1).
    violet: { backgroundColor: theme.colors["surface.subtle"] },
    rose: { backgroundColor: theme.colors["surface.subtle"] },
    sky: { backgroundColor: theme.colors["surface.tint.sky"] },
    accent: { backgroundColor: theme.colors["accent.subtle"] },
    neutral: { backgroundColor: theme.colors["surface.subtle"] },
  });

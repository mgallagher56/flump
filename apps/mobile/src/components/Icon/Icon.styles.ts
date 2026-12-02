import type { IconName } from "../../navigation/navItems";
import type { Theme } from "../../theme/ThemeProvider";

export type IconSize = "sm" | "md";
/**
 * `primary`, `secondary` and `accent` are the UI colours. The domain colours draw a glyph inside an
 * `IconTile` (E12 S11): `apricot` is debt (the chart's debt colour, never a danger token), `teal`
 * is the mortgage and home, `decor` the decorative accent.
 */
export type IconColor =
  | "primary"
  | "secondary"
  | "accent"
  | "teal"
  | "sage"
  | "apricot"
  | "violet"
  | "rose"
  | "sky"
  | "decor";

/**
 * The redesign's small stamp behind a glyph (web's W1 `Icon` API). Accepted now so screens are
 * built with the new API; today it draws nothing, and the restyle adds it as a token change.
 */
export type IconStamp = "none" | "small";

/** Web's `Icon` sizes: sm 16, md 24. The art is drawn on a 24 grid and scales with the box. */
export const ICON_SIZES = { sm: 16, md: 24 } as const satisfies Record<IconSize, number>;

/** An icon grows with the text size up to this multiple (200% text). */
export const MAX_ICON_SCALE = 2;

/** Glyphs that point the way (a change, a row's chevron). They never take a stamp. */
const DIRECTION_GLYPHS: ReadonlySet<IconName> = new Set([
  "arrow-up",
  "arrow-down",
  "chevron-right",
  "chevron-left",
  "minus",
]);

/** The stamp an icon takes: the one asked for, except on a direction glyph, which never stamps. */
export function stampFor(name: IconName, stamp: IconStamp): IconStamp {
  return DIRECTION_GLYPHS.has(name) ? "none" : stamp;
}

export const createStyles = (theme: Theme) => ({
  /** `accent` is the selected tab's teal, as web's current bottom bar item. */
  stroke: {
    primary: theme.colors["text.primary"],
    secondary: theme.colors["text.secondary"],
    accent: theme.colors.primary,
    teal: theme.colors.primary,
    sage: theme.colors["chart.wealth"],
    apricot: theme.colors["chart.debt"],
    violet: theme.colors["chart.accentPurple"],
    rose: theme.colors["chart.series5"],
    sky: theme.colors["chart.accentCyan"],
    decor: theme.colors.accent,
  } satisfies Record<IconColor, string>,
});

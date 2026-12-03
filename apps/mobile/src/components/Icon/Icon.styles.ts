import type { IconName } from "../../navigation/navItems";
import type { Theme } from "../../theme/ThemeProvider";

export type IconSize = "sm" | "md";
/**
 * `primary`, `secondary` and `accent` are the UI colours. The domain colours draw a glyph inside an
 * `IconTile` (E12 S11): `apricot` is debt (the chart's debt colour, never a danger token), `teal`
 * is the mortgage and home, `decor` the decorative accent. Violet and rose are the orb's only
 * (STYLE-GUIDE 2.7 MC1), so no glyph takes them.
 */
export type IconColor =
  | "primary"
  | "secondary"
  | "accent"
  | "teal"
  | "sage"
  | "apricot"
  | "sky"
  | "decor"
  | "onHero";

/** The redesign's small stamp behind a glyph (spec 3.4; web's W1 `Icon` API). */
export type IconStamp = "none" | "small";

/** Web's `Icon` sizes: sm 16, md 24. The art is drawn on a 24 grid and scales with the box. */
export const ICON_SIZES = { sm: 16, md: 24 } as const satisfies Record<IconSize, number>;

/** An icon grows with the text size up to this multiple (200% text). */
export const MAX_ICON_SCALE = 2;

/** The glyph's stroke on lucide's 24 grid, plain and in the small stamp (spec 3.4). */
export const ICON_STROKE = { plain: 2, stamped: 2.2 } as const;

/**
 * Glyphs that point the way or answer yes or no (spec 3.5's twelve lucide names, the same list as
 * web's app-look.css). They never take a stamp. Names the app has no shape for yet are listed so a
 * glyph added later is covered from the start.
 */
export const DIRECTION_GLYPHS: ReadonlySet<string> = new Set([
  "chevron-down",
  "chevron-up",
  "chevron-left",
  "chevron-right",
  "arrow-right",
  "arrow-left",
  "arrow-up",
  "arrow-down",
  "x",
  "check",
  "external-link",
  "minus",
]);

/** The stamp an icon takes: the one asked for, except on a direction glyph, which never stamps. */
export function stampFor(name: IconName, stamp: IconStamp): IconStamp {
  return DIRECTION_GLYPHS.has(name) ? "none" : stamp;
}

/**
 * The small stamp's paper reaches past the glyph by this share of its side on every edge: spec 3.4
 * sets a 16 point glyph in a 22 point disc. Pulled back by the same margin, so the stamp grows into
 * the control's padding and moves nothing (as web's `margin: -3px`).
 */
export const SMALL_STAMP_PAD = 3 / 16;

/**
 * The stamp's paper (web's `gradients.stampPaper`, packages/tokens/src/gradients.ts): lit at 40%
 * across and 30% down, `material.stamp.highlight` there fading to `material.stamp.paper` at `stop`
 * of the way to the farthest corner, as CSS's `radial-gradient(circle at 40% 30%, ...)`.
 */
export const STAMP_PAPER = {
  cx: 0.4,
  cy: 0.3,
  /** CSS's farthest-corner radius from (0.4, 0.3) of the box. */
  r: Math.hypot(1 - 0.4, 1 - 0.3),
  /** The small stamp's disc (`gradients.stampDisc`). */
  discStop: 0.72,
  /** The full stamp's paper (`gradients.stampSeal`). */
  sealStop: 0.7,
} as const;

/**
 * A react-native-svg gradient id from React's `useId`, which may hold characters a `url(#...)`
 * reference cannot.
 */
export const svgId = (reactId: string, part: string): string =>
  `${part}-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

export const createStyles = (theme: Theme) => ({
  /** `accent` is the selected tab's teal, as web's current bottom bar item. */
  stroke: {
    primary: theme.colors["text.primary"],
    secondary: theme.colors["text.secondary"],
    accent: theme.colors.primary,
    teal: theme.colors.primary,
    sage: theme.colors["chart.wealth"],
    apricot: theme.colors["chart.debt"],
    sky: theme.colors["chart.accentCyan"],
    decor: theme.colors.accent,
    /** The hero card's ink (`text.onHero`), for the change arrow beside its words. */
    onHero: theme.colors["text.onHero"],
  } satisfies Record<IconColor, string>,
  paper: {
    highlight: theme.colors["material.stamp.highlight"],
    paper: theme.colors["material.stamp.paper"],
  },
  /**
   * The small stamp's rim, press and drop: web's `shadows.stampSmall` (packages/tokens
   * gradients.ts), composed here from the same material.stamp colours because the native token set
   * has no stamp shadows.
   */
  smallStampShadow: [
    `inset 0 1px 0 0 ${theme.colors["material.stamp.glint"]}`,
    `inset 0 -1px 2px 0 ${theme.colors["material.stamp.shade"]}`,
    `0 1px 1px 0 ${theme.colors["material.stamp.shade"]}`,
  ].join(", "),
});

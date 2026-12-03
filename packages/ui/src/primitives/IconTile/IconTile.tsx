import type { LucideIcon } from "lucide-react";
import type { FC } from "react";
import { cx } from "../../../styled-system/css";
import { ICON_STROKE_WIDTH } from "../Icon/Icon.styles";
import { iconTile } from "./IconTile.styles";

/**
 * The tile colours. One colour per area of the app, on its home card, its page headers and its
 * tiles (owner request, 19 Nov 2026, replacing the E16 P9.3 teal, sage, apricot, neutral map).
 * A colour names an area and never says anything about a figure.
 */
export type IconTileTone =
  | "teal"
  | "sage"
  | "apricot"
  | "sky"
  | "rose"
  | "violet"
  | "accent"
  | "neutral";

/** The areas of the app, each with one colour everywhere. */
export type IconTileDomain =
  | "net-worth"
  | "mortgage"
  | "pension"
  | "savings"
  | "debt"
  | "pay"
  | "tax"
  | "budget"
  | "accounts";

/**
 * The one home for each area's colour (law 16). The home section cards read it too
 * (`sectionColours.ts`). Teal: net worth, mortgage. Sky: pension. Sage: savings. Apricot: debt.
 * Violet: tax. Rose: budget and pay. Damson (accent): accounts.
 */
export const ICON_TILE_DOMAIN_TONE: Record<IconTileDomain, IconTileTone> = {
  "net-worth": "teal",
  mortgage: "teal",
  pension: "sky",
  savings: "sage",
  debt: "apricot",
  pay: "rose",
  tax: "violet",
  budget: "rose",
  accounts: "accent",
};

/** The stamp sizes. 40 is the app tile; 16 to 24 are the stamp sheet's; 32 the bottom bar seal's. */
export const ICON_TILE_SIZES = [16, 20, 24, 32, 40] as const;
export type IconTileSize = (typeof ICON_TILE_SIZES)[number];

/**
 * The one switch for the 16 and 20px rule (spec 3.3; rings at every size, coordinator ruling 2 Dec 2026). True draws the
 * ring at every size, as the approved reference shows; false applies the stated rule (no ring,
 * the glyph at full scale and stroke 2.4) at 16 and 20px.
 */
export const STAMP_RING_AT_SMALL_SIZES = true;

/**
 * The glyph's pixel size in a stamp (the stamp sheet's rule, spec 3.3): round(size x 0.78) at 16
 * and 20px, round(size x 0.58) from 24px. The 40px app tile keeps today's 20px glyph (Icon `md`),
 * which the stamp draws at 0.84 scale.
 */
export const stampGlyphPx = (size: IconTileSize): number => {
  if (size === 40) return 20;
  return Math.round(size * (size <= 20 ? 0.78 : 0.58));
};

export interface IconTileProps {
  /** A glyph component, e.g. `import { PiggyBank } from "lucide-react"`. */
  icon: LucideIcon;
  /** Picks the ink from the domain map. Ignored when `tone` is given. */
  domain?: IconTileDomain;
  /** Explicit ink, for things outside the areas. Defaults to neutral: the page's area ink. */
  tone?: IconTileTone;
  /** The stamp's side in px, 16 to 40. Defaults to 40, the app tile. */
  size?: IconTileSize;
  /**
   * Accessible name. Omit when the tile sits beside visible text that already names it (the
   * usual case): the tile is then decorative and hidden from assistive technology.
   */
  label?: string;
  /**
   * The marketing tile only: the glyph in the tone's colour rather than text.primary. The web
   * app's stamp always draws the glyph in its ink (the approved prototype ignores this prop).
   */
  colouredIcon?: boolean;
  className?: string;
}

/** The full stamp: a paper seal with a pressed ring and glyph in the area's ink. */
export const IconTile: FC<IconTileProps> = ({
  icon: Glyph,
  domain,
  tone,
  size = 40,
  label,
  colouredIcon = false,
  className,
}) => {
  const resolvedTone = tone ?? (domain ? ICON_TILE_DOMAIN_TONE[domain] : "neutral");
  const ring = STAMP_RING_AT_SMALL_SIZES || size > 20;
  return (
    <span
      className={cx(iconTile({ tone: resolvedTone, colouredIcon }), className)}
      data-domain={domain}
      data-ring={String(ring)}
      data-size={size}
      data-tile-tone={resolvedTone}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <Glyph
        aria-hidden="true"
        focusable="false"
        size={stampGlyphPx(size)}
        // The marketing tile's stroke. The web app's stamp sets 2.1 (2.4 without the ring) in CSS,
        // which outranks this attribute (app-look.css).
        strokeWidth={ICON_STROKE_WIDTH}
      />
    </span>
  );
};

export default IconTile;

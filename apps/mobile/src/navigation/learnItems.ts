import type { LearnDomain, LearnIconName } from "@repo/ui/learn";
import type { IconName } from "../components/Icon/iconNames";
import type { IconTileTone } from "../components/IconTile/IconTile.styles";

/**
 * Web's `ICON_TILE_DOMAIN_TONE` for the money guides' domains (`@repo/ui/learn`): budget and pay
 * rose, debt apricot (never rose), mortgage teal, savings sage, pension sky.
 */
export const LEARN_DOMAIN_TONE = {
  budget: "rose",
  pay: "rose",
  debt: "apricot",
  mortgage: "teal",
  savings: "sage",
  pension: "sky",
} as const satisfies Record<LearnDomain, IconTileTone>;

/** Web's `LEARN_ICONS` by the app's names for the same stamp glyphs. */
export const LEARN_ICON = {
  "list-checks": "list-checks",
  "file-text": "file-text",
  receipt: "receipt",
  "credit-card": "credit-card",
  house: "house",
  "piggy-bank": "piggy-bank",
  sprout: "sprout",
  "hand-coins": "hand-coins",
  "shield-check": "shield-check",
  "chart-line": "chart-line",
  briefcase: "briefcase",
} as const satisfies Record<LearnIconName, IconName>;

/** One guide in the app, also opened by `flump://learn/<slug>`, as web's `/learn/<slug>`. */
export const learnGuidePath = (slug: string) =>
  ({ pathname: "/learn/[slug]", params: { slug } }) as const;

import type { OrbTone } from "../components/GlassOrb/GlassOrb";
import type { FeatureGroup } from "./featureIndex";

/*
 * The orb colours of the features and area pages. Pure data. An area's orb is the colour its section
 * has in the app (`ICON_TILE_DOMAIN_TONE` in packages/ui, STYLE-GUIDE 2.4; owner, 22 Dec 2026), so
 * colour helps people know an area on the site, on the web and on the phone. Debt is apricot, never
 * rose (MC2). Budget and income share rose, as they do in the app.
 */

/** Four hero orbs, biggest first. */
export type HeroTones = readonly [OrbTone, OrbTone, OrbTone, OrbTone];

/** The features page's hero. */
export const FEATURES_HERO_TONES: HeroTones = ["sky", "violet", "teal", "rose"];

/** Each area page's hero: the area's own colour first and biggest, then others beside it. */
export const AREA_HERO_TONES: Record<
  "accounts" | "budget" | "pay" | "savings-and-pension" | "debt-and-borrowing",
  HeroTones
> = {
  accounts: ["petrol", "violet", "teal", "rose"],
  budget: ["rose", "teal", "sky", "violet"],
  pay: ["rose", "sky", "teal", "violet"],
  "savings-and-pension": ["sage", "sky", "violet", "teal"],
  // Never rose on the debt page.
  "debt-and-borrowing": ["apricot", "teal", "sky", "teal"],
};

/** The AI connection page's hero (its approved prototype); its question cards' orbs take them in turn. */
export const AI_HERO_TONES: HeroTones = ["violet", "sky", "rose", "teal"];

/** Each index group's small orb: its area's colour. The groups that are not areas take the rest. */
export const GROUP_TONES: Record<FeatureGroup["key"], OrbTone> = {
  home: "teal",
  accounts: "petrol",
  budget: "rose",
  pay: "rose",
  "savings-and-pension": "sage",
  "debt-and-borrowing": "apricot",
  "ai-connection": "violet",
  settings: "teal",
};

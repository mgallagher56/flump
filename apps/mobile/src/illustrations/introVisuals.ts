import type {
  PageHelpKey,
  SectionSwitchKey,
  FeatureSwitchKey,
  SetupPickKey,
  TourAreaKey,
} from "@flump/api-contract";
/**
 * The intro's pictures on the phone, as web's `introVisuals.ts`: each tour area's document scene
 * (the same shared scenes and sample figures web draws, `@repo/ui/illustration-data`) and stamp,
 * each section switch's stamp, and what each page's "How this page works" shows. Web's stamps by
 * glyph and area (`ICON_TILE_DOMAIN_TONE`): take-home pay rose, net worth teal, debt apricot,
 * pension sky, tax violet, mortgage teal.
 */
import { SECTION_SWITCH_COPY, tourAreaCopy } from "@flump/copy/intro";
import type { DocumentScene } from "@repo/ui/illustration-data";
import type { IconName } from "../components/Icon/iconNames";
import type { IconTileTone } from "../components/IconTile/IconTile.styles";

/** An area's stamp: the glyph and the area's tone (`IconTile`). */
export interface IntroTile {
  readonly name: IconName;
  readonly tone: IconTileTone;
}

const TILES = {
  takeHomePay: { name: "briefcase", tone: "rose" },
  netWorth: { name: "trending-up", tone: "teal" },
  debts: { name: "credit-card", tone: "apricot" },
  pension: { name: "landmark", tone: "sky" },
  tax: { name: "file-text", tone: "violet" },
  mortgage: { name: "house", tone: "teal" },
  landlord: { name: "key-round", tone: "teal" },
  splitCosts: { name: "hand-coins", tone: "accent" },
  partner: { name: "user-plus", tone: "accent" },
  business: { name: "receipt", tone: "rose" },
} as const satisfies Record<string, IntroTile>;

/** Each tour area's example picture and stamp. */
export const TOUR_AREA_VISUAL: Readonly<
  Record<TourAreaKey, { readonly scene: DocumentScene; readonly tile: IntroTile }>
> = {
  pay: { scene: "feature-pay", tile: TILES.takeHomePay },
  budget: { scene: "feature-budget", tile: TILES.netWorth },
  debt: { scene: "feature-debt", tile: TILES.debts },
  savings: { scene: "feature-savings-pension", tile: TILES.pension },
  accounts: { scene: "feature-accounts", tile: TILES.netWorth },
};

/** Each section switch's stamp, on the switches and on its first-visit intro where it has one. */
export const SECTION_SWITCH_TILE: Readonly<Record<FeatureSwitchKey, IntroTile>> = {
  debt: TILES.debts,
  pension: TILES.pension,
  tax: TILES.tax,
  mortgage: TILES.mortgage,
  landlord: TILES.landlord,
  invoicing: TILES.takeHomePay,
  splitCosts: TILES.splitCosts,
  partner: TILES.partner,
  business: TILES.business,
};

/** The stamp of each answer to set-up's question. */
export const SETUP_PICK_TILE: Readonly<Record<SetupPickKey, IntroTile>> = {
  debt: TILES.debts,
  mortgage: TILES.mortgage,
  pension: TILES.pension,
  selfEmployed: TILES.takeHomePay,
  renting: TILES.landlord,
  splitCosts: TILES.splitCosts,
};

/**
 * What a page's help shows beside its points: a tour area's example where the page is one of the
 * tour's areas or part of one, else the page's section stamp; Home shows the net worth stamp.
 */
export type PageHelpVisual =
  | { readonly kind: "area"; readonly area: TourAreaKey }
  | { readonly kind: "section"; readonly section: SectionSwitchKey }
  | { readonly kind: "tile"; readonly tile: IntroTile };

export const PAGE_HELP_VISUAL: Readonly<Record<PageHelpKey, PageHelpVisual>> = {
  home: { kind: "tile", tile: TILES.netWorth },
  pay: { kind: "area", area: "pay" },
  budget: { kind: "area", area: "budget" },
  debt: { kind: "area", area: "debt" },
  savings: { kind: "area", area: "savings" },
  pension: { kind: "area", area: "savings" },
  retirement: { kind: "area", area: "savings" },
  accounts: { kind: "area", area: "accounts" },
  mortgage: { kind: "section", section: "mortgage" },
  tax: { kind: "section", section: "tax" },
  invoicing: { kind: "section", section: "invoicing" },
};

/** The chip above a page help's heading: the area's or section's name and stamp, if it has one. */
export function pageHelpChip(
  visual: PageHelpVisual,
  ukRules = true,
): { readonly label: string; readonly tile: IntroTile } | null {
  if (visual.kind === "area") {
    return {
      label: tourAreaCopy(visual.area, ukRules).area,
      tile: TOUR_AREA_VISUAL[visual.area].tile,
    };
  }
  if (visual.kind === "section") {
    return {
      label: SECTION_SWITCH_COPY[visual.section].label,
      tile: SECTION_SWITCH_TILE[visual.section],
    };
  }
  return null;
}

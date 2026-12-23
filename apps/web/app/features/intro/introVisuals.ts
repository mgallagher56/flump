import type {
  PageHelpKey,
  SectionSwitchKey,
  FeatureSwitchKey,
  SetupPickKey,
  TourAreaKey,
} from "@flump/api-contract";
import { SECTION_SWITCH_COPY, tourAreaCopy } from "@flump/copy/intro";
import {
  Briefcase,
  CreditCard,
  FileText,
  HandCoins,
  House,
  KeyRound,
  Landmark,
  Receipt,
  TrendingUp,
  UserPlus,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { DocumentScene, IconTileDomain } from "@repo/ui";

/** An area's stamp: the glyph and the area whose ink it takes (IconTile). */
export interface IntroTile {
  readonly icon: IconComponent;
  readonly domain: IconTileDomain;
}

/**
 * The stamps of the intro design (Marc, 16 Dec 2026): take-home pay, net worth (Budget and
 * Accounts), debts, pension, tax and mortgage. Landlord has a key, so it is not taken for Property (owner, 22 Dec 2026).
 */
const TILES = {
  takeHomePay: { icon: Briefcase, domain: "pay" },
  netWorth: { icon: TrendingUp, domain: "net-worth" },
  debts: { icon: CreditCard, domain: "debt" },
  pension: { icon: Landmark, domain: "pension" },
  tax: { icon: FileText, domain: "tax" },
  mortgage: { icon: House, domain: "mortgage" },
  landlord: { icon: KeyRound, domain: "mortgage" },
  splitCosts: { icon: HandCoins, domain: "accounts" },
  partner: { icon: UserPlus, domain: "accounts" },
  business: { icon: Receipt, domain: "pay" },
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
 * What a page's "How this page works" shows beside its points: a tour area's example (with its
 * note) where the page is one of the tour's areas or part of one, else the page's section stamp.
 * Home has neither: it shows the net worth stamp alone.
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

import type { HomeExtraCard } from "@flump/api-contract";
import { ICON_TILE_DOMAIN_TONE } from "@repo/ui";
import type { IconTileDomain, IconTileTone } from "@repo/ui";
import type { DashboardWidgetKey } from "~/utils/pageConfig";

/**
 * One colour per home section card (owner request, 19 Nov 2026). The colour comes from the one
 * area map in `@repo/ui` (`ICON_TILE_DOMAIN_TONE`), so a card and its page match: the page
 * headers and tiles read the same map. No status colour is used (gold, series7, is the warning
 * colour, so it is left out): a colour names a section, it never says anything about the figure.
 * The title and icon always name it too.
 */
export type SectionColour = "teal" | "sage" | "apricot" | "sky" | "rose" | "violet" | "damson";

const GRAPH_COLOURS = ["teal", "sage", "apricot", "sky"] as const;

export type GraphColour = (typeof GRAPH_COLOURS)[number];

export const isGraphColour = (colour: SectionColour): colour is GraphColour =>
  GRAPH_COLOURS.some((c) => c === colour);

/** The area each home section belongs to. The retired retirement section shares pension. */
const SECTION_DOMAIN: Record<DashboardWidgetKey, IconTileDomain> = {
  debt: "debt",
  mortgage: "mortgage",
  savings: "savings",
  pension: "pension",
  retirement: "pension",
  tax: "tax",
  budget: "budget",
};

/** The icon tile tone for each colour (damson is the accent tile). */
export const SECTION_TILE_TONE: Record<SectionColour, IconTileTone> = {
  teal: "teal",
  sage: "sage",
  apricot: "apricot",
  sky: "sky",
  rose: "rose",
  violet: "violet",
  damson: "accent",
};

const toColour = (tone: IconTileTone): SectionColour =>
  tone === "accent" ? "damson" : (tone as SectionColour);

export const SECTION_COLOURS = Object.fromEntries(
  (Object.keys(SECTION_DOMAIN) as Array<DashboardWidgetKey>).map((key) => [
    key,
    toColour(ICON_TILE_DOMAIN_TONE[SECTION_DOMAIN[key]]),
  ]),
) as Record<DashboardWidgetKey, SectionColour>;

/** The area each added card's figure comes from, so its colour is the one its page has. */
const EXTRA_CARD_DOMAIN: Record<HomeExtraCard | "account", IconTileDomain> = {
  income: "pay",
  leftOver: "budget",
  billsAhead: "budget",
  goals: "savings",
  nextDates: "net-worth",
  breathingRoom: "budget",
  retirementIncome: "pension",
  workLog: "pay",
  taxPot: "tax",
  groupExpenses: "budget",
  allowances: "savings",
  savedPlan: "budget",
  business: "pay",
  // The colour of the line it draws, which is one of the graph colours.
  account: "savings",
};

export const extraCardColour = (card: HomeExtraCard | "account"): SectionColour =>
  toColour(ICON_TILE_DOMAIN_TONE[EXTRA_CARD_DOMAIN[card]]);

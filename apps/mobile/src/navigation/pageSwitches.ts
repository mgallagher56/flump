/**
 * What More and the tablet sidebar list for a person (E12 S9, plan 9.10): a mirror of web's menus
 * (`filterNavRoutes`). Which pages and switches are on is the contract's one
 * list, read by web too. Plain data and functions, so web's `mobileNavParity.test.tsx` runs both
 * over every combination of switches and fails when they drift.
 */
import {
  areaOfKey,
  featureAllowedInCountry,
  isEnabledKey,
  isPageEnabled,
  PAGE_KEYS,
  usesUkRules,
} from "@flump/api-contract";
import type { EnabledKey, FeatureKey } from "@flump/api-contract";
import {
  BUSINESS_PAGES,
  FEATURE_GROUP_LABELS,
  HOME_TAB_ITEM,
  MORE_APP_ONLY_FOOTER,
  MORE_FOOTER,
  MORE_GROUPS,
  MORTGAGE_ESTIMATES_PAGE,
  PHONE_TAB_ITEMS,
  PROFILE_PAGE,
  TOOLS_AND_GUIDES,
} from "./navItems";
import type { MoreGroup, MorePage } from "./navItems";

/** One area in the tablet sidebar: a group with its heading, or a group left with one page. */
export type MoreEntry =
  | { readonly kind: "group"; readonly key: string; readonly label: string; pages: Array<MorePage> }
  | {
      readonly kind: "row";
      /** Web's key for the row: the group's when it collapses under the group's name. */
      readonly key: string;
      readonly label: string;
      readonly icon: MorePage["icon"];
      readonly webRoute: string;
      /** The page it opens (`flump://page/<pageKey>`). */
      readonly pageKey: string;
    };

/** Profile facts beyond `enabledPages` that gate conditional More items. */
export interface MoreNavFacts {
  /**
   * The profile's main work (`employmentType`) is self-employed. No longer decides Work log and
   * invoicing (owner, 16 Dec 2026: the invoicing switch alone does); kept until the app's screens
   * stop passing it.
   */
  readonly selfEmployed?: boolean;
  /**
   * The rollout flags: the areas open to this person (`GET /features`). Null or absent while not
   * known, when every area counts as open, as on web.
   */
  readonly features?: ReadonlyArray<FeatureKey> | null;
  /** The profile's country: an area it does not have is left out. */
  readonly country?: string | null;
  /** The person has set up a business, so the switch leads to it and their own menus leave it out. */
  readonly hasBusiness?: boolean;
}

/** Whether an area is open to this person. With the flags unknown, every area counts as open. */
export function isAreaOpen(facts: MoreNavFacts, area: FeatureKey): boolean {
  return (
    featureAllowedInCountry(area, facts.country) &&
    (!facts.features || facts.features.includes(area))
  );
}

/**
 * Whether a page or switch shows: the person has it on and its area is open (rollout flags). The
 * person's choice is kept while the area is closed, so it comes back as it was when the area opens.
 */
export function isPageShown(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: EnabledKey,
  facts: MoreNavFacts = {},
): boolean {
  const area = areaOfKey(key);
  return isPageEnabled(enabledPages, key) && (area === undefined || isAreaOpen(facts, area));
}

/** The rollout area of each `flump://page/<key>` page that is neither a page nor a switch. */
const OTHER_PAGE_AREA = new Map<string, FeatureKey>([
  ["takeHome", "pay"],
  ["pay", "pay"],
  ["mortgage-estimates", "mortgageEstimates"],
  ["tools", "calculators"],
  ["connectAi", "connectAi"],
  // The imports an AI connection staged belong to Connect AI's area.
  ["imports", "connectAi"],
  ["yourYear", "yourYear"],
  ["yearPlan", "yearPlan"],
  ["plans", "plans"],
  ["checkIn", "checkIn"],
  ["search", "helpCentre"],
]);

/**
 * Whether `flump://page/<key>` leads into an area not open to this person yet (rollout flags). Then
 * the app says the area is coming soon (`AreaGate`), as web's area gate does.
 */
export function isPageInClosedArea(key: string, facts: MoreNavFacts): boolean {
  const area = pageArea(key);
  return area !== undefined && !isAreaOpen(facts, area);
}

/** The rollout area a `flump://page/<key>` page belongs to, if it has one (Settings has none). */
export function pageArea(key: string): FeatureKey | undefined {
  return areaOfKey(key) ?? OTHER_PAGE_AREA.get(key);
}

/**
 * The person's own page list with pages in areas not open yet left out (rollout flags), for lists
 * that filter by it (Home's setup checklist). Unknown flags keep the list as it is; with nothing
 * stored, every page counts as chosen, so only the flags narrow it.
 */
export function pagesInOpenAreas(
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): ReadonlyArray<string> | undefined {
  if (!facts.features && usesUkRules(facts.country)) {
    return enabledPages ?? undefined;
  }
  return (enabledPages ?? PAGE_KEYS).filter((key) => {
    const area = areaOfKey(key);
    return area === undefined || isAreaOpen(facts, area);
  });
}

/**
 * Whether the menus list a page: its area is open to the person, their country has it, they have it
 * on, and one listed only once its area is known to be open (`onlyOnceOpen`) is. A page outside the
 * groups (Settings, Calculators) needs only the area and the country. The tablet's header asks too:
 * a page with no row to mark keeps its Back.
 *
 * Web's menus list a closed area marked "Coming soon". Both stores turn down an app that shows
 * unfinished parts, so the phone leaves it out (docs/audit/plans/decisions/2026-12-23-app-stores.md).
 * The person's choice is kept, so the page is listed once its area opens, and an old link to it
 * still says it is coming soon.
 */
export function isMoreRowListed(
  key: string,
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): boolean {
  const page = [
    ...MORE_GROUPS.flatMap((group): ReadonlyArray<MorePage> => group.pages),
    MORTGAGE_ESTIMATES_PAGE,
  ].find((item) => item.key === key);
  if (page === undefined) {
    return isFooterPageListed(key, facts);
  }
  if (key === "business" && facts.hasBusiness === true) {
    return false;
  }
  const area = pageArea(key);
  if (area !== undefined && !isAreaOpen(facts, area)) {
    return false;
  }
  const switchKey = page.switchKey ?? key;
  if (
    page.alwaysOn !== true &&
    !(isEnabledKey(switchKey) && isPageEnabled(enabledPages, switchKey))
  ) {
    return false;
  }
  return (
    page.onlyOnceOpen !== true || (area !== undefined && facts.features?.includes(area) === true)
  );
}

/** More's pages the person chose, less any `isMoreRowListed` leaves out. */
function chosenMorePages(
  pages: ReadonlyArray<MorePage>,
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): Array<MorePage> {
  return pages.filter((page) => isMoreRowListed(page.key, enabledPages, facts));
}

/**
 * The areas the tablet sidebar lists for these switched-on pages, as web's side menu: switched-off
 * pages dropped, a group left with no page dropped, and a group left with one page turned into a
 * row for it. With no profile read, the default set.
 */
export function moreEntries(
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts = {},
): Array<MoreEntry> {
  return groupEntries(MORE_GROUPS, enabledPages, facts);
}

function groupEntries(
  groups: ReadonlyArray<MoreGroup>,
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): Array<MoreEntry> {
  const entries: Array<MoreEntry> = [];
  for (const group of groups) {
    const pages = chosenMorePages(group.pages, enabledPages, facts);
    if (pages.length === 0) {
      continue;
    }
    const [only] = pages;
    if (pages.length === 1 && only) {
      // Web's collapse. Under the group's name, the row keeps the group's key and icon.
      const row: MoreEntry =
        group.collapseTo === "group"
          ? {
              kind: "row",
              key: group.key,
              label: group.label,
              icon: group.icon,
              webRoute: only.webRoute,
              pageKey: only.key,
            }
          : {
              kind: "row",
              key: only.key,
              label: only.label,
              icon: only.icon,
              webRoute: only.webRoute,
              pageKey: only.key,
            };
      entries.push(row);
      continue;
    }
    entries.push({ kind: "group", key: group.key, label: group.label, pages });
  }
  return entries;
}

/** The areas with Mortgage estimates in its own, where web lists it after Mortgage. */
const groupsWithEstimates = (facts: MoreNavFacts): Array<MoreGroup> =>
  MORE_GROUPS.map((group) =>
    group.key === "borrowing" && featureAllowedInCountry("mortgageEstimates", facts.country)
      ? { ...group, pages: [...group.pages, MORTGAGE_ESTIMATES_PAGE] }
      : group,
  );

/** The pages of one area, for the row above the page's title (web's `areaTabsFor`). */
export interface AreaPages {
  /** The area's name. */
  readonly label: string;
  /** Its pages, in the menus' order. `shortLabel` is for a name too long for the row. */
  readonly pages: ReadonlyArray<MorePage & { readonly shortLabel?: string }>;
}

/** Whether an area holds a page: one of its rows, or Mortgage estimates, which the sidebar does not list. */
const areaHolds = (group: (typeof MORE_GROUPS)[number], key: string): boolean =>
  group.pages.some((page) => page.key === key) ||
  (group.key === "borrowing" && key === MORTGAGE_ESTIMATES_PAGE.key);

/**
 * The pages to choose between beside `key`: those of its area the person has on, less any not open
 * yet. Undefined outside the areas, on a page that is switched off, and with one page left.
 */
export function areaPagesFor(
  key: string,
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts = {},
): AreaPages | undefined {
  const group = groupsWithEstimates(facts).find((area) =>
    area.pages.some((page) => page.key === key),
  );
  if (!group) {
    return undefined;
  }
  const pages = chosenMorePages(group.pages, enabledPages, facts);
  if (pages.length < 2 || !pages.some((page) => page.key === key)) {
    return undefined;
  }
  return {
    label: group.label,
    pages: pages.map((page) =>
      page.key === "invoicing" ? { ...page, shortLabel: PHONE_TAB_ITEMS.invoicing.label } : page,
    ),
  };
}

/** Tools and guides as an area, for the row beside the collapsed sidebar (web's `toolsAndGuidesItem`). */
export function toolsPagesFor(key: string, facts: MoreNavFacts = {}): AreaPages | undefined {
  if (!TOOLS_AND_GUIDES.pageKeys.has(key)) {
    return undefined;
  }
  const pages = moreFooterEntries(facts).filter((page) => TOOLS_AND_GUIDES.pageKeys.has(page.key));
  return pages.length < 2 ? undefined : { label: TOOLS_AND_GUIDES.label, pages };
}

/** The first page of the area holding `key`: the one whose tab on the bar stands for the area. */
export const areaHomeKey = (key: string): string | undefined =>
  MORE_GROUPS.find((group) => areaHolds(group, key))?.pages[0].key;

/** The group holding a page, by the group's key: in the tablet sidebar, the one that starts open. */
export function groupHolding(
  entries: ReadonlyArray<MoreEntry>,
  pageKey: string | null,
): string | null {
  if (pageKey === null) {
    return null;
  }
  const group = entries.find(
    (entry) => entry.kind === "group" && entry.pages.some((page) => page.key === pageKey),
  );
  return group?.key ?? null;
}

/** The rollout area of each More footer tile that has one; Settings has none and always shows. */
const FOOTER_AREA = new Map<string, FeatureKey>([
  ["accounts", "accountsList"],
  ["imports", "connectAi"],
  ["tools", "calculators"],
]);

/**
 * Whether a footer tile's area is open to this person and is for their country (web's
 * `isMenuRowInCountry`). Calculators work from UK rules. Money guides and Where to get help with
 * money have no rollout area; they too are written for the UK.
 */
function isFooterPageListed(key: string, facts: MoreNavFacts): boolean {
  if (key === "learn" || key === "moneyHelp") {
    return usesUkRules(facts.country);
  }
  const area = FOOTER_AREA.get(key);
  return area === undefined || isAreaOpen(facts, area);
}

/** One of More's footer tiles. */
export type MoreFooterEntry = (typeof MORE_FOOTER | typeof MORE_APP_ONLY_FOOTER)[number];

/**
 * The pages outside the areas, as web's menu lists them, then the phone's own Imports. One whose
 * area is not open yet is left out, as the areas' pages are.
 */
export function moreFooterEntries(facts: MoreNavFacts = {}): ReadonlyArray<MoreFooterEntry> {
  return [...MORE_FOOTER, ...MORE_APP_ONLY_FOOTER].filter((page) =>
    isFooterPageListed(page.key, facts),
  );
}

/** One tile of More's grid. */
type FeatureTile = Pick<MorePage, "key" | "label" | "icon">;

export interface FeatureGroup {
  readonly key: string;
  readonly label: string;
  readonly pages: ReadonlyArray<FeatureTile>;
}

/**
 * Everything the person can open, for More's grid, as web's All features (`featureGroups`): Home,
 * Accounts and each area left with one page as "Everyday", then the areas in the menus' order, the
 * tools and guides, and the person's own pages. The pages on the tab bar are here too, so a page has
 * one place whatever the person picked for the bar. Web leaves Profile and Settings to its profile
 * menu, which the phone does not have.
 */
export function featureGroups(
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts = {},
): Array<FeatureGroup> {
  const areas = groupEntries(groupsWithEstimates(facts), enabledPages, facts);
  const outside = moreFooterEntries(facts);
  return [
    {
      ...FEATURE_GROUP_LABELS.everyday,
      pages: [
        HOME_TAB_ITEM,
        ...outside.filter((page) => page.key === "accounts"),
        ...areas.flatMap((area) => (area.kind === "row" ? [{ ...area, key: area.pageKey }] : [])),
      ],
    },
    ...areas.flatMap((area) => (area.kind === "group" ? [area] : [])),
    {
      key: TOOLS_AND_GUIDES.key,
      label: TOOLS_AND_GUIDES.label,
      pages: outside.filter((page) => TOOLS_AND_GUIDES.pageKeys.has(page.key)),
    },
    {
      ...FEATURE_GROUP_LABELS.yourAccount,
      pages: [
        PROFILE_PAGE,
        ...outside.filter(
          (page) => page.key !== "accounts" && !TOOLS_AND_GUIDES.pageKeys.has(page.key),
        ),
      ],
    },
  ].filter((group) => group.pages.length > 0);
}

/** The business's own More: its pages that are not on the bar, then what is the person's. */
export const BUSINESS_MORE: ReadonlyArray<FeatureGroup> = [
  { key: "business", label: "Business", pages: BUSINESS_PAGES },
  {
    ...FEATURE_GROUP_LABELS.yourAccount,
    pages: [PROFILE_PAGE, ...MORE_FOOTER.filter((page) => page.key === "settings")],
  },
];

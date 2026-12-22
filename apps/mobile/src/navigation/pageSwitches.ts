/**
 * Which pages a person has switched on, and what More lists for them (E12 S9, plan 9.10): a mirror
 * of web's `apps/web/app/utils/pageConfig.ts` (`isPageEnabled`, the opt-in list and the
 * following-page rule) and of its phone drawer (`filterNavRoutes`, then `withoutBarPages`). Plain
 * data and functions, so web's `mobileNavParity.test.tsx` runs both over every combination of
 * switchable pages and fails when they drift.
 */
import {
  DEFAULT_PHONE_TABS,
  featureAllowedInCountry,
  SETTINGS_SWITCH_KEYS,
  usesUkRules,
} from "@flump/api-contract";
import type { FeatureKey, SettingsSwitchKey } from "@flump/api-contract";
import { findMorePage, MORE_APP_ONLY_FOOTER, MORE_FOOTER, MORE_GROUPS } from "./navItems";
import type { MorePage } from "./navItems";

/** Web's `AppPageKey`: the pages a person can switch on and off. */
export type PageKey =
  | "accounts"
  | "budget"
  | "debt"
  | "savings"
  | "pension"
  | "retirement"
  | "mortgage"
  | "tax";

/**
 * Pages that are never switched on their own and follow another page (web's
 * `FOLLOWING_PAGE_KEYS`): Retirement shows wherever Pension does.
 */
const FOLLOWING_PAGE_KEYS: Readonly<Partial<Record<PageKey, PageKey>>> = {
  retirement: "pension",
};

const PAGE_KEYS: ReadonlyArray<PageKey> = [
  "accounts",
  "budget",
  "debt",
  "savings",
  "pension",
  "retirement",
  "mortgage",
  "tax",
];

/**
 * The section switches that are not pages (web's `SectionOnlyKey`, owner 16 Dec 2026): `landlord`
 * shows the buy to let parts of Mortgage and Accounts, `invoicing` shows Work log and invoicing.
 * Kept in `enabledPages` beside the page keys.
 */
type SectionOnlyKey = "landlord" | "invoicing";

/** Every key `enabledPages` can hold (web's `EnabledKey`). */
export type EnabledKey = PageKey | SectionOnlyKey;

/**
 * Off until switched on (web's `OPT_IN_PAGE_KEYS`): Self Assessment, and the landlord and
 * invoicing switches.
 */
const OPT_IN_PAGE_KEYS: ReadonlySet<EnabledKey> = new Set<EnabledKey>([
  "tax",
  "landlord",
  "invoicing",
]);

/** What a person with nothing stored has on (web's `DEFAULT_ENABLED_PAGES`). */
const DEFAULT_ENABLED_PAGES: ReadonlyArray<PageKey> = PAGE_KEYS.filter(
  (key) => !(key in FOLLOWING_PAGE_KEYS) && !OPT_IN_PAGE_KEYS.has(key),
);

const isPageKey = (key: string): key is PageKey =>
  (PAGE_KEYS as ReadonlyArray<string>).includes(key);

/**
 * Web's `isPageEnabled`: whether a page or section switch is on. Nothing stored (missing, not a
 * list, or empty) is the default set, without the opt-in keys.
 */
export function isPageEnabled(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: EnabledKey,
): boolean {
  const followed = isPageKey(key) ? FOLLOWING_PAGE_KEYS[key] : undefined;
  if (followed) {
    return isPageEnabled(enabledPages, followed);
  }
  if (!enabledPages || !Array.isArray(enabledPages) || enabledPages.length === 0) {
    return (DEFAULT_ENABLED_PAGES as ReadonlyArray<string>).includes(key);
  }
  return enabledPages.includes(key);
}

/** One entry of More above its footer: a group with its heading, or a group left with one page. */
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
      /** The page's area is not open to the person yet: listed marked "Coming soon". */
      readonly comingSoon?: boolean;
    };

/** The default middle tab page keys (when `phoneTabs` is null or omitted). */
const DEFAULT_BAR_PAGE_KEYS: ReadonlySet<string> = new Set(DEFAULT_PHONE_TABS);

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
  /** The profile's country: an area it does not have is left out, never marked "Coming soon". */
  readonly country?: string | null;
}

/** The rollout area each switchable page belongs to (web's `PAGE_FEATURE`). */
const PAGE_AREA: Readonly<Record<PageKey, FeatureKey>> = {
  accounts: "accountsList",
  budget: "budget",
  debt: "debt",
  savings: "savings",
  pension: "pension",
  retirement: "retirement",
  mortgage: "mortgage",
  tax: "selfAssessment",
};

/** Whether an area is open to this person. With the flags unknown, every area counts as open. */
export function isAreaOpen(facts: MoreNavFacts, area: FeatureKey): boolean {
  return (
    featureAllowedInCountry(area, facts.country) &&
    (!facts.features || facts.features.includes(area))
  );
}

/**
 * Whether a page shows: the person switched it on and its area is open (rollout flags). The
 * person's choice is kept while the area is closed, so it comes back as it was when the area opens.
 */
export function isPageShown(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: PageKey,
  facts: MoreNavFacts = {},
): boolean {
  return isPageEnabled(enabledPages, key) && isAreaOpen(facts, PAGE_AREA[key]);
}

/** The rollout area of each `flump://page/<key>` page that is not a switchable page. */
const OTHER_PAGE_AREA = new Map<string, FeatureKey>([
  ["takeHome", "pay"],
  ["pay", "pay"],
  ["invoicing", "workLog"],
  ["mortgage-estimates", "mortgageEstimates"],
  ["tools", "calculators"],
  ["connectAi", "connectAi"],
  // The imports an AI connection staged belong to Connect AI's area.
  ["imports", "connectAi"],
  ["splitCosts", "splitCosts"],
  ["business", "business"],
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
  return isPageKey(key) ? PAGE_AREA[key] : OTHER_PAGE_AREA.get(key);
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
  return (enabledPages ?? PAGE_KEYS).filter(
    (key) => !isPageKey(key) || isAreaOpen(facts, PAGE_AREA[key]),
  );
}

/**
 * Web's `isSelfEmployedWorkVisible`: Work log and invoicing shows when the invoicing section switch
 * is on (owner, 16 Dec 2026, replacing "self-employed, or Self Assessment on") and its area is open.
 */
export function isSelfEmployedWorkVisible(
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): boolean {
  return isAreaOpen(facts, "workLog") && isSelfEmployedWorkChosen(enabledPages);
}

/** Whether Work log and invoicing is the person's, open or not: the invoicing switch is on. */
function isSelfEmployedWorkChosen(enabledPages: ReadonlyArray<string> | null | undefined): boolean {
  return isPageEnabled(enabledPages, "invoicing");
}

/** A More page's area: its own page's, or Work log's. */
function morePageArea(page: MorePage): FeatureKey | undefined {
  if (page.showWhen === "selfEmployedWork") {
    return "workLog";
  }
  return pageArea(page.key);
}

/**
 * Whether the menus may list a page: always, but for one listed only once its area is known to be
 * open (`onlyOnceOpen`). The tablet's header asks too: a page with no row to mark keeps its Back.
 */
export function isMoreRowListed(key: string, facts: MoreNavFacts): boolean {
  if (findMorePage(key)?.onlyOnceOpen !== true) {
    return true;
  }
  const area = pageArea(key);
  return area !== undefined && facts.features?.includes(area) === true;
}

/**
 * More's pages the person chose, each marked `comingSoon` while its area is not open to them yet
 * (owner choice, 16 December 2026: listed marked "Coming soon", as web's menus).
 */
function chosenMorePages(
  pages: ReadonlyArray<MorePage>,
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): Array<MorePage> {
  return pages.flatMap((page) => {
    const chosen =
      page.showWhen === "selfEmployedWork"
        ? isSelfEmployedWorkChosen(enabledPages)
        : page.alwaysOn === true || (isPageKey(page.key) && isPageEnabled(enabledPages, page.key));
    if (!chosen) {
      return [];
    }
    const area = morePageArea(page);
    if (area !== undefined && !featureAllowedInCountry(area, facts.country)) {
      return [];
    }
    if (!isMoreRowListed(page.key, facts)) {
      return [];
    }
    return area === undefined || isAreaOpen(facts, area) ? [page] : [{ ...page, comingSoon: true }];
  });
}

/**
 * What More lists above its footer for these switched-on pages, as web's phone drawer: switched-off
 * pages dropped, a group left with no page dropped, a group left with one page turned into a row
 * for it, then whatever the tab bar already shows dropped. With no profile read, the default set.
 */
export function moreEntries(
  enabledPages: ReadonlyArray<string> | null | undefined,
  barPageKeys: ReadonlySet<string> = DEFAULT_BAR_PAGE_KEYS,
  facts: MoreNavFacts = {},
): Array<MoreEntry> {
  const entries: Array<MoreEntry> = [];
  for (const group of MORE_GROUPS) {
    const pages = chosenMorePages(group.pages, enabledPages, facts);
    if (pages.length === 0) {
      continue;
    }
    const [only] = pages;
    if (pages.length === 1 && only) {
      // Web's collapse. Under the group's name, the row keeps the group's key and icon.
      const row: MoreEntry =
        "collapseTo" in group && group.collapseTo === "group"
          ? {
              kind: "row",
              key: group.key,
              label: group.label,
              icon: group.icon,
              webRoute: only.webRoute,
              pageKey: only.key,
              comingSoon: only.comingSoon,
            }
          : {
              kind: "row",
              key: only.key,
              label: only.label,
              icon: only.icon,
              webRoute: only.webRoute,
              pageKey: only.key,
              comingSoon: only.comingSoon,
            };
      if (!barPageKeys.has(row.pageKey)) {
        entries.push(row);
      }
      continue;
    }
    const shown = pages.filter((page) => !barPageKeys.has(page.key));
    if (shown.length > 0) {
      entries.push({ kind: "group", key: group.key, label: group.label, pages: shown });
    }
  }
  return entries;
}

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
  ["connectAi", "connectAi"],
  ["imports", "connectAi"],
  ["tools", "calculators"],
]);

/**
 * Whether a footer tile is for this person's country (web's `isMenuRowInCountry`). Calculators work
 * from UK rules. Money guides have no rollout area; they too are written for the UK.
 */
function isFooterPageInCountry(
  key: string,
  area: FeatureKey | undefined,
  country: string | null | undefined,
): boolean {
  if (key === "learn") {
    return usesUkRules(country);
  }
  return area === undefined || featureAllowedInCountry(area, country);
}

/** One of More's footer tiles, marked while its area is not open to the person yet. */
export type MoreFooterEntry = (typeof MORE_FOOTER | typeof MORE_APP_ONLY_FOOTER)[number] & {
  readonly comingSoon: boolean;
};

/**
 * More's footer tiles less any the tab bar already shows, as web's drawer footer leaves out a row
 * the phone bar shows: Accounts, when the person picked it as a tab. A tile whose area is not open
 * yet stays, marked `comingSoon` (the bar never shows a closed area).
 */
export function moreFooterEntries(
  barPageKeys: ReadonlySet<string> = DEFAULT_BAR_PAGE_KEYS,
  facts: MoreNavFacts = {},
): ReadonlyArray<MoreFooterEntry> {
  return [...MORE_FOOTER, ...MORE_APP_ONLY_FOOTER].flatMap((page) => {
    const area = FOOTER_AREA.get(page.key);
    if (!isFooterPageInCountry(page.key, area, facts.country)) {
      return [];
    }
    const comingSoon = area !== undefined && !isAreaOpen(facts, area);
    return !comingSoon && barPageKeys.has(page.key) ? [] : [{ ...page, comingSoon }];
  });
}

/** A list with the given section switches set on or off and every other key kept as it was. */
const setSwitches = (
  list: ReadonlyArray<string>,
  choices: Readonly<Partial<Record<SettingsSwitchKey, boolean>>>,
): Array<string> => {
  const base = list.filter(
    (key) => !(SETTINGS_SWITCH_KEYS as ReadonlyArray<string>).includes(key) || !(key in choices),
  );
  const added = SETTINGS_SWITCH_KEYS.filter((key) => choices[key] === true && !base.includes(key));
  return [...base, ...added];
};

/**
 * Web's `withSectionSwitches`: a stored page list with the given section switches set on or off and
 * every other key kept as it was. Nothing stored (missing or empty) first stands for the default
 * set, so switching one never turns the default pages off (an empty list means "the defaults", not
 * "none"). Switches left out of `choices` keep their stored value; those set on go at the end, in
 * the switches' order.
 */
export function withSectionSwitches(
  list: ReadonlyArray<string> | null | undefined,
  choices: Readonly<Partial<Record<SettingsSwitchKey, boolean>>>,
): Array<string> {
  return setSwitches(list && list.length > 0 ? list : DEFAULT_ENABLED_PAGES, choices);
}

/** The section switches that are pages with a Home section of their own (web's dashboard keys). */
const DASHBOARD_SWITCHES: ReadonlySet<SettingsSwitchKey> = new Set<SettingsSwitchKey>([
  "debt",
  "pension",
  "tax",
  "mortgage",
]);

/**
 * The profile change for section switches, as web's Sections you use writes it: the page list, and
 * the Home section list for the switches that are pages, written only when the profile carries
 * that list, so an older backend's is not invented. An empty Home
 * list means every section is hidden, as on web, so it never becomes the default set. Landlord and invoicing have no Home section.
 */
export function sectionSwitchUpdate(
  profile: {
    readonly enabledPages?: ReadonlyArray<string> | null;
    readonly dashboardWidgets?: ReadonlyArray<string> | null;
  },
  choices: Readonly<Partial<Record<SettingsSwitchKey, boolean>>>,
) {
  const sections = Object.fromEntries(
    SETTINGS_SWITCH_KEYS.filter((key) => DASHBOARD_SWITCHES.has(key) && key in choices).map(
      (key) => [key, choices[key]],
    ),
  );
  const widgets = profile.dashboardWidgets;
  return {
    enabledPages: withSectionSwitches(profile.enabledPages, choices),
    ...(Array.isArray(widgets) &&
      Object.keys(sections).length > 0 && {
        dashboardWidgets: setSwitches(widgets, sections),
      }),
  };
}

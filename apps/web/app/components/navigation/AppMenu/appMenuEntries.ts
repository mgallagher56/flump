import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import { isUnder } from "../buildNavManifest";
import {
  ACCOUNTS_ROUTE,
  AUTH_NAV_ROUTES,
  BUSINESS_NAV_ROUTES,
  exampleAccountRows,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  isMenuRowInCountry,
  MENU_FOOTER_ROUTES,
  PROFILE_ROUTE,
  SETTINGS_ROUTE,
  TOOLS_AND_GUIDES,
} from "../navConfig";
import type { MenuFooterKey, NavRouteItem } from "../navConfig";

export interface AppMenuFacts {
  enabledPages: Array<string>;
  features?: RolloutFeatures;
  country?: string | null;
  /** Inside the business: its own pages, then Settings. */
  business?: boolean;
  /** The person has set up a business: the switch leads to it, and their own menu leaves it out. */
  hasBusiness?: boolean;
  /** Looking around with an example, which has no settings of its own. */
  isExample?: boolean;
}

/**
 * Which row under the pages is the current page: Accounts on any accounts page (the list, an
 * account, net worth history), Calculators under /tools, and Money guides under /learn but for its
 * help page, which has a row of its own. Profile's row is the account's own.
 */
export function currentMenuRow(pathname: string): MenuFooterKey | "profile" | undefined {
  if (isUnder(pathname, ACCOUNTS_ROUTE)) {
    return "accounts";
  }
  if (isUnder(pathname, "/tools")) {
    return "tools";
  }
  if (isUnder(pathname, "/learn/help")) {
    return "moneyHelp";
  }
  if (isUnder(pathname, "/learn")) {
    return "learn";
  }
  if (isUnder(pathname, PROFILE_ROUTE)) {
    return "profile";
  }
  return isUnder(pathname, SETTINGS_ROUTE) ? "settings" : undefined;
}

/** Whether `item` is the page at `pathname`, or the page it sits under. */
export function isCurrentMenuItem(item: NavRouteItem, pathname: string): boolean {
  if (MENU_FOOTER_ROUTES.some((row) => row.key === item.key)) {
    return currentMenuRow(pathname) === item.key;
  }
  if (item.route === undefined) {
    return false;
  }
  return isUnder(pathname, item.route);
}

const inTools = (row: NavRouteItem) => (TOOLS_AND_GUIDES as ReadonlySet<string>).has(row.key);

/**
 * The signed-in menu's rows and groups, in order: Home, the person's areas, Accounts, "Tools and
 * guides" and Settings. A page whose area is not open yet stays, marked "Coming soon".
 */
export function appMenuEntries({
  enabledPages,
  features = null,
  country,
  business = false,
  hasBusiness = false,
  isExample = false,
}: AppMenuFacts): Array<NavRouteItem> {
  const rows = MENU_FOOTER_ROUTES.filter((row) => isMenuRowInCountry(row, country)).map(
    (row): NavRouteItem => ({
      ...row,
      comingSoon: "feature" in row && !isFeatureOn(features, row.feature),
    }),
  );
  const settings = rows.filter((row) => row.key === "settings");
  if (business) {
    return [...BUSINESS_NAV_ROUTES, ...settings];
  }
  const tools = rows.filter(inTools);
  return [
    HOME_NAV_ROUTE,
    ...filterNavRoutes(AUTH_NAV_ROUTES, enabledPages, { features, country, hasBusiness }),
    ...rows.filter((row) => row.key === "accounts"),
    ...(tools.length > 0 ? [{ key: "toolsAndGuides", icon: tools[0].icon, children: tools }] : []),
    ...(isExample ? exampleAccountRows(features) : settings),
  ];
}

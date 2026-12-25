import { Inbox } from "@flump/icons/web";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import {
  AUTH_NAV_ROUTES,
  BUSINESS_NAV_ROUTES,
  exampleAccountRows,
  MENU_FOOTER_ROUTES,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  IMPORTS_ROUTE,
  isMenuRowInCountry,
} from "../navConfig";
import type { MenuFooterKey, NavRouteItem } from "../navConfig";

export interface FeatureGroup {
  /** The locale key of its heading. */
  key: string;
  pages: Array<NavRouteItem>;
}

/** The tile that says how many wait. */
export const IMPORTS_KEY = "imports";

const TOOLS: ReadonlyArray<MenuFooterKey> = ["tools", "learn", "moneyHelp"];

/**
 * Everything the person can open, in groups: Home, Accounts and each area left with one page as
 * "Everyday", then the areas in the menu's order, the tools and guides, and Imports while one waits.
 * Profile and Settings are in the profile menu beside the grid's button at every width, so no tile
 * repeats them (owner, 25 December 2026).
 * Inside the business, its pages take the place of all but the last group.
 * A page whose area is not open yet stays, marked "Coming soon", as in the menus.
 */
export function featureGroups(
  enabledPages: Array<string>,
  {
    features = null,
    country,
    business = false,
    hasBusiness = false,
    isExample = false,
    importsWait = false,
  }: {
    features?: RolloutFeatures;
    country?: string | null;
    business?: boolean;
    hasBusiness?: boolean;
    isExample?: boolean;
    importsWait?: boolean;
  } = {},
): Array<FeatureGroup> {
  const areas = filterNavRoutes(AUTH_NAV_ROUTES, enabledPages, { features, country, hasBusiness });
  const rows = (keys: ReadonlyArray<MenuFooterKey>): Array<NavRouteItem> =>
    MENU_FOOTER_ROUTES.filter(
      (row) => keys.includes(row.key) && isMenuRowInCountry(row, country),
    ).map((row) => ({
      ...row,
      comingSoon: "feature" in row && !isFeatureOn(features, row.feature),
    }));
  const yourAccount = {
    key: "yourAccount",
    pages: isExample
      ? exampleAccountRows(features)
      : importsWait
        ? [{ key: IMPORTS_KEY, route: IMPORTS_ROUTE, icon: Inbox }]
        : [],
  };
  const groups = business
    ? [{ key: "business", pages: [...BUSINESS_NAV_ROUTES] }, yourAccount]
    : [
        {
          key: "everyday",
          pages: [HOME_NAV_ROUTE, ...rows(["accounts"]), ...areas.filter((area) => !area.children)],
        },
        ...areas.flatMap(({ key, children }) => (children ? [{ key, pages: children }] : [])),
        { key: "toolsAndGuides", pages: rows(TOOLS) },
        yourAccount,
      ];
  return groups.filter((group) => group.pages.length > 0);
}

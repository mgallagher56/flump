import { UserRound } from "@flump/icons/web";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import {
  AUTH_NAV_ROUTES,
  BUSINESS_NAV_ROUTES,
  exampleAccountRows,
  MENU_FOOTER_ROUTES,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  isMenuRowInCountry,
  PROFILE_ROUTE,
} from "../navConfig";
import type { MenuFooterKey, NavRouteItem } from "../navConfig";

export interface FeatureGroup {
  /** The locale key of its heading. */
  key: string;
  pages: Array<NavRouteItem>;
}

const TOOLS: ReadonlyArray<MenuFooterKey> = ["tools", "learn", "moneyHelp"];
const ACCOUNT: ReadonlyArray<MenuFooterKey> = ["settings"];

/**
 * Everything the person can open, in groups: Home, Accounts and each area left with one page as
 * "Everyday", then the areas in the menu's order, the tools and guides, and the person's own pages.
 * Inside the business, its pages take the place of all but the person's own.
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
  }: {
    features?: RolloutFeatures;
    country?: string | null;
    business?: boolean;
    hasBusiness?: boolean;
    isExample?: boolean;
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
      : [{ key: "profile", route: PROFILE_ROUTE, icon: UserRound }, ...rows(ACCOUNT)],
  };
  if (business) {
    return [{ key: "business", pages: [...BUSINESS_NAV_ROUTES] }, yourAccount];
  }
  return [
    {
      key: "everyday",
      pages: [HOME_NAV_ROUTE, ...rows(["accounts"]), ...areas.filter((area) => !area.children)],
    },
    ...areas.flatMap(({ key, children }) => (children ? [{ key, pages: children }] : [])),
    { key: "toolsAndGuides", pages: rows(TOOLS) },
    yourAccount,
  ].filter((group) => group.pages.length > 0);
}

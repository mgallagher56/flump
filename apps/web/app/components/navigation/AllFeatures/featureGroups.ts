import { UserRound } from "@flump/icons/web";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import type { FooterRowKey } from "../currentFooterRow";
import {
  AUTH_NAV_ROUTES,
  DRAWER_FOOTER_ROUTES,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  isMenuRowInCountry,
  PROFILE_ROUTE,
} from "../navConfig";
import type { NavRouteItem } from "../navConfig";

export interface FeatureGroup {
  /** The locale key of its heading. */
  key: string;
  pages: Array<NavRouteItem>;
}

const TOOLS: ReadonlyArray<FooterRowKey> = ["tools", "learn", "moneyHelp"];
const ACCOUNT: ReadonlyArray<FooterRowKey> = ["settings", "whatYouUse", "connectAi"];

/**
 * Everything the person can open, in groups: Home, Accounts and each area left with one page as
 * "Everyday", then the areas in the menu's order, the tools and guides, and the person's own pages.
 * A page whose area is not open yet stays, marked "Coming soon", as in the menus.
 */
export function featureGroups(
  enabledPages: Array<string>,
  { features = null, country }: { features?: RolloutFeatures; country?: string | null } = {},
): Array<FeatureGroup> {
  const areas = filterNavRoutes(AUTH_NAV_ROUTES, enabledPages, { features, country });
  const rows = (keys: ReadonlyArray<FooterRowKey>): Array<NavRouteItem> =>
    DRAWER_FOOTER_ROUTES.filter(
      (row) => keys.includes(row.key) && isMenuRowInCountry(row, country),
    ).map((row) => ({
      ...row,
      comingSoon: "feature" in row && !isFeatureOn(features, row.feature),
    }));
  return [
    {
      key: "everyday",
      pages: [HOME_NAV_ROUTE, ...rows(["accounts"]), ...areas.filter((area) => !area.children)],
    },
    ...areas.flatMap(({ key, children }) => (children ? [{ key, pages: children }] : [])),
    { key: "toolsAndGuides", pages: rows(TOOLS) },
    {
      key: "yourAccount",
      pages: [{ key: "profile", route: PROFILE_ROUTE, icon: UserRound }, ...rows(ACCOUNT)],
    },
  ].filter((group) => group.pages.length > 0);
}

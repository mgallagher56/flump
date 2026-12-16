import type { PhoneTabKey } from "@flump/api-contract";
import { Ellipsis } from "@flump/icons/web";
import { Icon } from "@repo/ui";
import type { AppNavChild, AppNavItem } from "@repo/ui";
import type { TFunction } from "i18next";
import type { RolloutFeatures } from "~/utils/rollout";
import enCommon from "../../../public/locales/en/common.json";
import {
  AUTH_NAV_ROUTES,
  DEFAULT_BOTTOM_BAR_TABS,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  PHONE_TABS,
} from "./navConfig";
import type { BottomBarTab, NavRouteItem } from "./navConfig";

export const MORE_NAV_KEY = "more";

/** Home and the keys of the top-level menu items (pages and groups). */
const TOP_LEVEL_KEYS: ReadonlySet<string> = new Set([
  HOME_NAV_ROUTE.key,
  ...AUTH_NAV_ROUTES.map((route) => route.key),
]);

/**
 * Top-level items inline on tablets: the default bottom bar's tabs that are top-level menu items
 * (Home, Budget, Pay). A default tab inside a group (Savings, in Savings and retirement) does not pull
 * its group inline, nor mark the page inline, so the tablet drawer keeps it. The rest wait for
 * navWide. The person's own phone tabs do not change the tablet top bar.
 */
export const TABLET_INLINE_KEYS: ReadonlySet<string> = new Set(
  DEFAULT_BOTTOM_BAR_TABS.map((tab) => tab.key).filter((key) => TOP_LEVEL_KEYS.has(key)),
);

type Translate = TFunction | ((key: string, fallback?: string) => string);

/**
 * English labels from the same locale file the app loads, so every surface that draws the nav
 * (header, drawer, bottom bar, and the header on error and 404 pages) shows the same words even
 * when the translations have not loaded, never a raw key such as "borrowing".
 */
const EN_LABELS: Readonly<Record<string, string>> = enCommon;

const label = (t: Translate, key: string, fallback?: string): string =>
  (t as (k: string, f?: string) => string)(key, fallback ?? EN_LABELS[key] ?? key);

/** A phone tab's short English label, as the bar shows it ("Pay", "Tax", "Debt"). */
export const phoneTabLabel = (key: PhoneTabKey): string => EN_LABELS[PHONE_TABS[key].labelKey];

/** A nav label or description key, translated, with the English locale string as the fallback. */
export const navLabel = (t: Translate, key: string): string => label(t, key);

const toIcon = (route: NavRouteItem) =>
  route.icon ? <Icon icon={route.icon} size="sm" /> : undefined;

/** The tag beside a page whose area is not open yet (rollout flags). */
const comingSoonBadge = (t: Translate, route: NavRouteItem): string | undefined =>
  route.comingSoon ? label(t, "comingSoon") : undefined;

const toChild = (t: Translate, route: NavRouteItem): AppNavChild => ({
  key: route.key,
  label: label(t, route.label ?? route.key),
  href: route.route ?? "/",
  description: route.description ? label(t, route.description) : undefined,
  icon: toIcon(route),
  badge: comingSoonBadge(t, route),
});

const toItem = (t: Translate, route: NavRouteItem): AppNavItem => {
  const children = (route.children ?? []).filter((c) => c.route);
  return {
    key: route.key,
    label: label(t, route.label ?? route.key),
    href: route.route ?? children[0]?.route ?? "/",
    icon: toIcon(route),
    children: children.length > 0 ? children.map((c) => toChild(t, c)) : undefined,
    badge: comingSoonBadge(t, route),
  };
};

export interface NavManifestOptions {
  /** Signed in. Signed-out visitors only get Home. */
  signedIn: boolean;
  enabledPages: Array<string>;
  isPageEnabled: (enabled: Array<string>, key: never) => boolean;
  selfEmployed?: boolean;
  /** The areas on for this person (rollout flags); null shows every area. */
  features?: RolloutFeatures;
  t: Translate;
}

/** Builds the @repo/ui `AppNavItem[]` manifest from `navConfig` (one source for every nav surface). */
export function buildNavManifest({
  signedIn,
  enabledPages,
  isPageEnabled,
  selfEmployed,
  features = null,
  t,
}: NavManifestOptions): Array<AppNavItem> {
  // "Home" is a real nav item at every width (owner ruling): inline wherever links are inline,
  // in the phone bottom bar below that. Signed out it is the only item.
  const home = toItem(t, HOME_NAV_ROUTE);
  if (!signedIn) {
    return [home];
  }
  const routes = filterNavRoutes(
    AUTH_NAV_ROUTES,
    enabledPages,
    isPageEnabled as Parameters<typeof filterNavRoutes>[2],
    { selfEmployed: Boolean(selfEmployed), features },
  );
  // On tablets (navInline up to navWide) the bar shows the bottom bar's pages (Home, Accounts,
  // Budget, Pay) and the groups move into the menu, so every link keeps room to breathe at 768px.
  return [
    home,
    ...routes.map((route) => ({
      ...toItem(t, route),
      wideOnly: !TABLET_INLINE_KEYS.has(route.key),
    })),
  ];
}

const matches = (pathname: string, href: string): boolean =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

/** Key of the manifest entry (child first, then top level) that owns `pathname`. */
export function findActiveNavKey(items: Array<AppNavItem>, pathname: string): string | undefined {
  for (const item of items) {
    const child = item.children?.find((c) => matches(pathname, c.href));
    if (child) {
      return child.key;
    }
  }
  return items.find((item) => !item.children && matches(pathname, item.href))?.key;
}

/** Bottom bar tabs (Home and the three phone tabs) plus the More button that opens the drawer. */
export function buildBottomBarItems(
  t: Translate,
  tabs: ReadonlyArray<BottomBarTab> = DEFAULT_BOTTOM_BAR_TABS,
): Array<AppNavItem> {
  const items = tabs.map<AppNavItem>((tab) => ({
    key: tab.key,
    label: label(t, tab.labelKey),
    href: tab.to,
    icon: <Icon icon={tab.icon} />,
  }));
  return [
    ...items,
    {
      key: MORE_NAV_KEY,
      label: label(t, "more", "More"),
      href: "#",
      icon: <Icon icon={Ellipsis} />,
    },
  ];
}

/**
 * Active bottom bar tab for `pathname`, among `tabs`. Pay also owns Work log and invoicing, and
 * Self Assessment unless Self Assessment ("Tax") is a tab of its own. A page with no tab marks
 * nothing (it lives under More).
 */
export function findActiveBottomBarKey(
  pathname: string,
  tabs: ReadonlyArray<BottomBarTab> = DEFAULT_BOTTOM_BAR_TABS,
): string | undefined {
  if (pathname === "/") {
    return "home";
  }
  const own = tabs.find((tab) => tab.to !== "/" && matches(pathname, tab.to));
  if (own) {
    return own.key;
  }
  if (matches(pathname, "/app/self-assessment") || matches(pathname, "/app/invoicing")) {
    return tabs.find((tab) => tab.to === "/app/take-home")?.key;
  }
  return undefined;
}

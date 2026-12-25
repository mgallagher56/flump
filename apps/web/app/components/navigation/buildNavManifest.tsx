import type { PhoneTabKey } from "@flump/api-contract";
import { Ellipsis } from "@flump/icons/web";
import { Icon } from "@repo/ui";
import type { AppNavChild, AppNavItem, AreaTab } from "@repo/ui";
import type { TFunction } from "i18next";
import type { RolloutFeatures } from "~/utils/rollout";
import enCommon from "../../../public/locales/en/common.json";
import {
  AUTH_NAV_ROUTES,
  BUSINESS_NAV_ROUTES,
  BUSINESS_ROUTE,
  DEFAULT_BOTTOM_BAR_TABS,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  isToolOrGuide,
  menuFooterRows,
  PHONE_TABS,
  PROFILE_ROUTE,
  SETTINGS_ROUTE,
  SIGNED_OUT_NAV_ROUTES,
} from "./navConfig";
import type { BottomBarTab, NavRouteItem } from "./navConfig";

export const MORE_NAV_KEY = "more";

type Translate = TFunction | ((key: string, fallback?: string) => string);

/**
 * English labels from the same locale file the app loads, so every surface that draws the nav
 * (header, drawer, bottom bar, and the header on error and 404 pages) shows the same words even
 * when the translations have not loaded, never a raw key such as "borrowing".
 */
const EN_LABELS: Readonly<Record<string, string>> = enCommon;

const label = (t: Translate, key: string, fallback?: string): string =>
  (t as (k: string, f?: string) => string)(key, fallback ?? EN_LABELS[key] ?? key);

/** A phone tab's short English label, as the bar shows it ("Income", "Tax", "Debt"). */
export const phoneTabLabel = (key: PhoneTabKey): string => EN_LABELS[PHONE_TABS[key].labelKey];

/** A nav label key, translated, with the English locale string as the fallback. */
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
  /** Signed in. Signed-out visitors get Home and the pages that need no account. */
  signedIn: boolean;
  enabledPages: Array<string>;
  /** The areas on for this person (rollout flags); null shows every area. */
  features?: RolloutFeatures;
  /** The person's country: an area it does not have is left out. */
  country?: string | null;
  /** Inside the business: its own pages take the place of the person's. */
  business?: boolean;
  /** The person has set up a business: the switch leads to it, and no menu of theirs does. */
  hasBusiness?: boolean;
  t: Translate;
}

/** Builds the @repo/ui `AppNavItem[]` manifest from `navConfig` (one source for every nav surface). */
export function buildNavManifest({
  signedIn,
  enabledPages,
  features = null,
  country,
  business = false,
  hasBusiness = false,
  t,
}: NavManifestOptions): Array<AppNavItem> {
  // "Home" is a real nav item at every width (owner ruling): inline wherever links are inline (from
  // navWide), in the side menu on tablets and in the phone bottom bar.
  if (!signedIn) {
    return SIGNED_OUT_NAV_ROUTES.map((route) => toItem(t, route));
  }
  if (business) {
    return BUSINESS_NAV_ROUTES.map((route) => toItem(t, route));
  }
  const routes = filterNavRoutes(AUTH_NAV_ROUTES, enabledPages, { features, country, hasBusiness });
  return [HOME_NAV_ROUTE, ...routes].map((route) => toItem(t, route));
}

/** The two Homes: every page of theirs sits under them, so each is marked only on itself. */
const HOMES: ReadonlySet<string> = new Set(["/", BUSINESS_ROUTE]);

/** Whether `pathname` is the page at `href` or, unless that is a Home, one under it. */
export const isUnder = (pathname: string, href: string): boolean =>
  HOMES.has(href) ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

/** The page an area's name opens: its first one, passing over any not open to the person yet. */
const areaHref = (item: AppNavItem): string =>
  (item.children?.find((child) => child.badge === undefined) ?? item).href;

/**
 * The top bar's links: one for each area, opening its first page. The area's other pages are in the
 * row under the bar (`areaTabsFor`), so no menu opens from here (owner, 23 December 2026).
 */
export const topBarItems = (items: Array<AppNavItem>): Array<AppNavItem> =>
  items.map((item) => ({ ...item, href: areaHref(item), children: undefined }));

/** Key of the top bar link to mark at `pathname`: the area that holds the page, or the page's own. */
export const findActiveAreaKey = (
  items: Array<AppNavItem>,
  pathname: string,
): string | undefined => {
  const active = findActiveNavKey(items, pathname);
  return items.find(
    (item) => item.key === active || item.children?.some((child) => child.key === active),
  )?.key;
};

/** Names too long for a phone's row of tabs, by page key: the locale key of the short one. */
const SHORT_TAB_LABELS: Readonly<Record<string, string>> = {
  invoicing: PHONE_TABS.invoicing.labelKey,
};

export interface AreaTabsContent {
  /** The area's name. */
  label: string;
  items: Array<AreaTab>;
}

/**
 * The pages to show in the row under the top bar at `pathname`: those of the area the page is in.
 * Undefined outside the areas (Home, Accounts, Settings) and in an area with one page left.
 */
export function areaTabsFor(
  t: Translate,
  items: Array<AppNavItem>,
  pathname: string,
): AreaTabsContent | undefined {
  const area = items.find((item) => item.children?.some((child) => isUnder(pathname, child.href)));
  if (!area?.children || area.children.length < 2) {
    return undefined;
  }
  return {
    label: area.label,
    items: area.children.map((child) => {
      const short = SHORT_TAB_LABELS[child.key];
      return short === undefined ? child : { ...child, shortLabel: label(t, short) };
    }),
  };
}

export const toolsAndGuidesItem = (
  t: Translate,
  features: RolloutFeatures,
  country: string | null | undefined,
): AppNavItem =>
  toItem(t, {
    key: "toolsAndGuides",
    children: menuFooterRows(features, country).filter(isToolOrGuide),
  });

/** The same row for the pages of a business that no menu lists (`switchedOffHere`). */
export const businessTabs = (t: Translate): AreaTabsContent => ({
  label: label(t, "business"),
  items: BUSINESS_NAV_ROUTES.map(({ key, route }) => ({
    key,
    label: label(t, route === BUSINESS_ROUTE ? "business" : key),
    href: route,
  })),
});

/** Profile and Settings, the row on both pages (owner, 25 December 2026); undefined elsewhere. */
export const profileTabs = (t: Translate, pathname: string): AreaTabsContent | undefined => {
  const items = [
    { key: "profile", label: label(t, "profile"), href: PROFILE_ROUTE },
    { key: "settings", label: label(t, "settings"), href: SETTINGS_ROUTE },
  ];
  return items.some((page) => isUnder(pathname, page.href))
    ? { label: label(t, "profile"), items }
    : undefined;
};

/** Key of the manifest entry (child first, then top level) that owns `pathname`. */
export function findActiveNavKey(items: Array<AppNavItem>, pathname: string): string | undefined {
  for (const item of items) {
    const child = item.children?.find((c) => isUnder(pathname, c.href));
    if (child) {
      return child.key;
    }
  }
  return items.find((item) => !item.children && isUnder(pathname, item.href))?.key;
}

/** Bottom bar tabs (Home and the three phone tabs) plus the More button that opens the grid of every page. */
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

/** The first page of the area that holds `pathname`: the one that stands for the area. */
const areaHomeRoute = (pathname: string): string | undefined =>
  AUTH_NAV_ROUTES.find((area) =>
    area.children?.some((page) => page.route !== undefined && isUnder(pathname, page.route)),
  )?.children?.[0]?.route;

/**
 * Active bottom bar tab for `pathname`, among `tabs`. A page with a tab of its own marks that tab.
 * Any other page in an area marks the tab of the area's first page, which stands for the area:
 * Self Assessment and Work log mark Income, Pension marks Savings. A tab for a later page speaks
 * only for itself, so Income does not mark "Tax". A page with neither marks nothing (it lives
 * under More).
 */
export function findActiveBottomBarKey(
  pathname: string,
  tabs: ReadonlyArray<BottomBarTab> = DEFAULT_BOTTOM_BAR_TABS,
): string | undefined {
  if (pathname === "/") {
    return "home";
  }
  const own = tabs.find((tab) => tab.to !== "/" && isUnder(pathname, tab.to));
  if (own) {
    return own.key;
  }
  const home = areaHomeRoute(pathname);
  return tabs.find((tab) => tab.to === home)?.key;
}

import {
  featureAllowedInCountry,
  DEFAULT_PHONE_TABS,
  isPhoneTabKey,
  PHONE_TAB_KEYS,
  resolvePhoneTabs,
} from "@flump/api-contract";
import type { PhoneTabKey } from "@flump/api-contract";
import type { Href } from "expo-router";
import { useMemo } from "react";
import { useFeaturesRead } from "../data/features";
import type { RolloutFeatures } from "../data/features";
import { useProfile } from "../data/profile";
import { profileEmploymentType } from "../data/profile";
import { HOME_TAB_ITEM, MORE_TAB_ITEM, PHONE_TAB_ITEMS, TABS } from "./navItems";
import type { TabItem } from "./navItems";
import { areaHomeKey, areaPagesFor, isAreaOpen, isPageShown, pageArea } from "./pageSwitches";
import type { MoreNavFacts } from "./pageSwitches";
import { useShell } from "./shell";
import { useSidebarNav } from "./sidebarMode";

const TAB_ITEMS_BY_KEY: Readonly<Record<PhoneTabKey, TabItem>> = PHONE_TAB_ITEMS;

/** Every tab route registered under `app/(app)/(tabs)/`, in a fixed order. */
export const ALL_TAB_ROUTES: ReadonlyArray<TabItem> = [
  HOME_TAB_ITEM,
  ...PHONE_TAB_KEYS.map((key) => TAB_ITEMS_BY_KEY[key]),
  MORE_TAB_ITEM,
];

/** The Expo Router path for each middle phone tab key. */
const TAB_PATH_FOR_KEY: Readonly<Record<PhoneTabKey, Href>> = {
  accounts: "/accounts",
  budget: "/budget",
  takeHome: "/pay",
  tax: "/tax",
  savings: "/savings",
  pension: "/pension",
  retirement: "/retirement",
  debt: "/debt",
  mortgage: "/mortgage",
  invoicing: "/invoicing",
};

/** The phone tab key whose tab route a path is on (`/budget`, `/accounts/history`), if any. */
export function tabKeyForPath(pathname: string): PhoneTabKey | undefined {
  const first = `/${pathname.split("/").find((part) => part !== "") ?? ""}`;
  return PHONE_TAB_KEYS.find((key) => TAB_PATH_FOR_KEY[key] === first);
}

/**
 * Pages whose tab route is their only home, on the bar or not: `/accounts`, `/budget?setup=common`
 * and `/pay?edit=1` are linked to directly, so these never open as `/page/<key>`.
 */
const ALWAYS_TAB_ROUTE_KEYS: ReadonlySet<PhoneTabKey> = new Set<PhoneTabKey>([
  "accounts",
  "budget",
  "takeHome",
]);

/** Whether a page's tab route is its only home, so it needs no profile to decide where it opens. */
export function isAlwaysTabRoute(key: string): boolean {
  return isPhoneTabKey(key) && ALWAYS_TAB_ROUTE_KEYS.has(key);
}

/**
 * The tab route a page opens on, or undefined when it opens as `/page/<key>` stacked over the
 * tabs: Accounts, Budget and Pay always, the others only while they are on the bar.
 */
export function tabPathFor(key: string, activeKeys: ReadonlySet<PhoneTabKey>): Href | undefined {
  if (!isPhoneTabKey(key)) {
    return undefined;
  }
  return isAlwaysTabRoute(key) || activeKeys.has(key) ? TAB_PATH_FOR_KEY[key] : undefined;
}

/**
 * The tab route a page opens on from its area's row (`useOpenAreaPage`): its own as above, and also
 * while the tab of the area's first page is on the bar, so the bar stays in view with that tab
 * marked. Undefined for a page with no tab route, or of an area with no tab on the bar.
 */
export function areaTabPathFor(
  key: string,
  activeKeys: ReadonlySet<PhoneTabKey>,
): Href | undefined {
  const own = tabPathFor(key, activeKeys);
  const home = areaHomeKey(key);
  return own === undefined && isPhoneTabKey(key) && isPhoneTabKey(home) && activeKeys.has(home)
    ? TAB_PATH_FOR_KEY[key]
    : own;
}

/**
 * Whether a page's tab route shows the page: it is on the bar, or the row of its area's pages opens
 * it there. Off both it opens as `/page/<key>`. Links and the route itself (`useOnBarTab`) both ask.
 */
export function isShownOnTab(
  key: PhoneTabKey,
  activeKeys: ReadonlySet<PhoneTabKey>,
  enabledPages: ReadonlyArray<string> | null | undefined,
  facts: MoreNavFacts,
): boolean {
  return (
    activeKeys.has(key) ||
    (areaTabPathFor(key, activeKeys) !== undefined &&
      areaPagesFor(key, enabledPages, facts)?.pages.some((page) => page.key === key) === true)
  );
}

/**
 * The bar's item to mark on a tab route: its own, else the tab of its area's first page, which
 * stands for the area (web's `findActiveBottomBarKey`): Self Assessment marks Income, Pension marks
 * Savings. "" when neither is on the bar. `atRoot` is false where the marked tab is not the page
 * itself, so a tap on it still opens its page.
 */
export function barPlaceFor(
  routeName: string | undefined,
  items: ReadonlyArray<TabItem>,
): { readonly key: string; readonly atRoot: boolean } {
  const own = items.find((item) => item.routeName === routeName);
  if (own) {
    return { key: own.key, atRoot: true };
  }
  const page = PHONE_TAB_KEYS.find((key) => TAB_ITEMS_BY_KEY[key].routeName === routeName);
  const home = page === undefined ? undefined : areaHomeKey(page);
  const tab = isPhoneTabKey(home) ? TAB_ITEMS_BY_KEY[home] : undefined;
  return { key: items.find((item) => item === tab)?.key ?? "", atRoot: false };
}

/** Whether this country has a phone tab's page: Self Assessment and Pension are only for the UK. */
export function isPhoneTabInCountry(key: PhoneTabKey, country: string | null | undefined): boolean {
  const area = pageArea(key);
  return area === undefined || featureAllowedInCountry(area, country);
}

/**
 * Whether a phone tab's page is on for this person (web's `isPhoneTabEnabled`). Take-home pay is
 * on unless its area is closed (rollout flags).
 */
export function isPhoneTabEnabled(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: PhoneTabKey,
  facts: MoreNavFacts = {},
): boolean {
  if (key === "takeHome") {
    return isAreaOpen(facts, "pay");
  }
  return isPageShown(enabledPages, key, facts);
}

/** A phone tab's short English label, as the bar shows it ("Income", "Tax", "Debt"). */
export function phoneTabLabel(key: PhoneTabKey): string {
  return TAB_ITEMS_BY_KEY[key].label;
}

/**
 * The three middle tab keys for a profile, via the contract's `resolvePhoneTabs`. With no profile
 * (loading or not cached yet), returns the default three.
 */
export function resolveMobilePhoneTabs(
  profile:
    | {
        readonly phoneTabs?: ReadonlyArray<string> | null;
        readonly enabledPages?: ReadonlyArray<string> | null;
        readonly employmentType?: unknown;
        readonly country?: string | null;
      }
    | null
    | undefined,
  features: RolloutFeatures = null,
): Array<PhoneTabKey> {
  if (!profile) {
    return [...DEFAULT_PHONE_TABS];
  }
  const facts = {
    selfEmployed: profileEmploymentType(profile) === "self-employed",
    features,
    country: profile?.country,
  };
  return resolvePhoneTabs(profile.phoneTabs, (key) =>
    isPhoneTabEnabled(profile.enabledPages, key, facts),
  );
}

/**
 * Every phone tab key this person has switched on, in the fixed order: the pages the sidebar lists,
 * each of which opens as its tab there.
 */
export function enabledPhoneTabKeys(
  profile:
    | {
        readonly enabledPages?: ReadonlyArray<string> | null;
        readonly employmentType?: unknown;
        readonly country?: string | null;
      }
    | null
    | undefined,
  features: RolloutFeatures = null,
): Array<PhoneTabKey> {
  const facts = {
    selfEmployed: profileEmploymentType(profile) === "self-employed",
    features,
    country: profile?.country,
  };
  return PHONE_TAB_KEYS.filter((key) => isPhoneTabEnabled(profile?.enabledPages, key, facts));
}

/**
 * The five tab bar items (Home, the three middle tabs, More). Returns `TABS` itself for the
 * default three so the bar keeps its item reference and skips re-measuring.
 */
export function tabItemsFor(middleKeys: ReadonlyArray<PhoneTabKey>): ReadonlyArray<TabItem> {
  if (
    middleKeys.length === DEFAULT_PHONE_TABS.length &&
    middleKeys.every((key, index) => key === DEFAULT_PHONE_TABS[index])
  ) {
    return TABS;
  }
  return [HOME_TAB_ITEM, ...middleKeys.map((key) => TAB_ITEMS_BY_KEY[key]), MORE_TAB_ITEM];
}

/** The saved pick as three distinct known keys (gaps filled from the defaults). */
export function pickOf(
  phoneTabs: ReadonlyArray<string> | null | undefined,
  country?: string | null,
): Array<PhoneTabKey> {
  return resolvePhoneTabs(phoneTabs, (key) => isPhoneTabInCountry(key, country));
}

/** Puts `key` in `slot`. A key already in another slot swaps with the one it replaces. */
export function placePhoneTab(
  pick: ReadonlyArray<PhoneTabKey>,
  slot: number,
  key: PhoneTabKey,
): Array<PhoneTabKey> {
  const next = [...pick];
  const current = next[slot];
  if (current === undefined) {
    return next;
  }
  const other = next.indexOf(key);
  if (other !== -1) {
    next[other] = current;
  }
  next[slot] = key;
  return next;
}

/**
 * The signed-in phone bar's resolved middle tabs, tab bar items, active key set and profile query.
 * `activeKeys` are the pages that open as their tab: the bar's three, or with the sidebar
 * (`useSidebarNav`) every phone tab page the person has switched on.
 * Offline, `useProfile({ enabled: false })` reads the sealed profile restored into the query cache.
 * `waiting` is true until the tabs are known: online while the profile's first attempt is loading
 * (a failed attempt falls back to the defaults at once, not after its retries, which can take about
 * 48 s; a retry that then succeeds swaps in the saved tabs), offline while the sealed cache is
 * being restored. Until then the
 * bar is not drawn and no route decides between a tab and `/page/<key>`, so nothing flashes.
 */
export function usePhoneTabs() {
  const shell = useShell();
  const profile = useProfile({ enabled: !shell.offline });
  const flags = useFeaturesRead({ enabled: !shell.offline });
  const features = flags.features;
  // The rollout flags too, online, so a tab for a closed area never shows and then goes.
  const waiting =
    (profile.data === undefined &&
      (shell.offline
        ? shell.restoringSaved === true
        : // As the flags' wait (`useFeaturesRead`): a later read of a profile that failed is
          // "pending" again with no error, so only a profile never failed counts as on its way.
          profile.errorUpdatedAt === 0 && !profile.isError && profile.failureCount === 0)) ||
    flags.waiting;
  const [first, second, third] = resolveMobilePhoneTabs(profile.data, features);
  const middleKeys = useMemo<ReadonlyArray<PhoneTabKey>>(
    () => (first && second && third ? [first, second, third] : DEFAULT_PHONE_TABS),
    [first, second, third],
  );
  const items = useMemo(() => tabItemsFor(middleKeys), [middleKeys]);
  // With the sidebar there is no bar: every switched-on page opens as its tab, never stacked.
  const sidebar = useSidebarNav();
  const enabledKey = sidebar ? enabledPhoneTabKeys(profile.data, features).join(",") : "";
  const activeKeys = useMemo<ReadonlySet<PhoneTabKey>>(
    () => new Set(sidebar ? enabledKey.split(",").filter(isPhoneTabKey) : middleKeys),
    [sidebar, enabledKey, middleKeys],
  );
  return { middleKeys, items, activeKeys, profile, features, waiting };
}

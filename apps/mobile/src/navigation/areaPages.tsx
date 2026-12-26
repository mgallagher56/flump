import { SETTINGS } from "@flump/copy/settings";
import { router, useNavigation, useSegments } from "expo-router";
import { useCallback } from "react";
import type { ReactElement } from "react";
import { AreaTabs } from "../components/AreaTabs/AreaTabs";
import { useExample } from "./exampleMode";
import { TOOLS_AND_GUIDES } from "./navItems";
import { useOpenTab } from "./openTab";
import { areaHomeKey, areaPagesFor, toolsPagesFor } from "./pageSwitches";
import { areaTabPathFor, usePhoneTabs } from "./phoneTabs";
import { useSidebarListsPages, useSidebarNav } from "./sidebarMode";
import { useSpaces } from "./spaces";

/** Pages with a route of their own rather than `/page/<key>` or a tab, by the route's name. */
const PAGE_KEY_BY_ROUTE = new Map([
  ["pay", "takeHome"],
  ["split-costs/index", "splitCosts"],
  ["plan-a-change/index", "plans"],
  ["business", "business"],
]);

/** The first page of the row `key` is in: its area's, or Calculators for Tools and guides. */
const rowHomeKey = (key: string): string | undefined =>
  areaHomeKey(key) ?? (TOOLS_AND_GUIDES.pageKeys.has(key) ? "tools" : undefined);

/** The key of the page a route shows: a tab's file, or a stacked page's path with its `key` param. */
const pageKeyOf = (name: string, key?: string): string | undefined =>
  name === "page/[key]" ? key : (PAGE_KEY_BY_ROUTE.get(name) ?? name);

/** A route of the stack the row's page is on, as far as this file reads it. */
interface StackRoute {
  readonly name: string;
  readonly params?: { readonly key?: unknown };
}

/** A navigator, as far as this file reads it. */
interface Navigator {
  getState(): { readonly type?: string; readonly routes: ReadonlyArray<StackRoute> } | undefined;
  getParent(): Navigator | undefined;
}

/** The app's stack the page is in: Business has a stack and tabs of its own inside it. */
function stackRoutes(navigation: Navigator): ReadonlyArray<StackRoute> {
  for (let at: Navigator | undefined = navigation; at; at = at.getParent()) {
    const state = at.getState();
    if (state?.type === "stack" && !state.routes.some(({ name }) => name === "(bar)")) {
      return state.routes;
    }
  }
  return [];
}

/** How many pages of the area whose first page is `home` lie right under the top of the stack. */
function pagesOfAreaBeneath(routes: ReadonlyArray<StackRoute>, home: string | undefined): number {
  let count = 0;
  for (const { name, params } of routes.slice(0, -1).reverse()) {
    const pageKey = pageKeyOf(name, typeof params?.key === "string" ? params.key : undefined);
    if (pageKey === undefined || rowHomeKey(pageKey) !== home) {
      break;
    }
    count += 1;
  }
  return count;
}

/**
 * Opens a page from its area's row. The pages of an area sit side by side, so nothing piles up under
 * them: where the area has a tab on the bar the page opens in the tabs, with the bar in view, and
 * elsewhere it takes the place of the stacked page the row is on, and of any page of the area under
 * that (Mortgage estimates opened from Mortgage), so Back leaves the area. From a
 * tab, a page with no tab route of its own (Group expenses, Business) is pushed, so Back returns.
 */
function useOpenAreaPage(): (key: string) => void {
  const { activeKeys } = usePhoneTabs();
  const openTab = useOpenTab();
  const navigation = useNavigation();
  const segments = useSegments();
  const onTab = (segments as ReadonlyArray<string>).includes("(tabs)");
  return useCallback(
    (key: string) => {
      const tabPath = areaTabPathFor(key, activeKeys);
      if (tabPath) {
        openTab(tabPath);
        return;
      }
      const page = { pathname: "/page/[key]", params: { key } } as const;
      if (onTab) {
        router.push(page);
        return;
      }
      const beneath = pagesOfAreaBeneath(stackRoutes(navigation), rowHomeKey(key));
      if (beneath > 0) {
        router.dismiss(beneath);
      }
      router.replace(page);
    },
    [activeKeys, openTab, onTab, navigation],
  );
}

/**
 * The pages of the area `pageKey` is in, for the person looking (web's row under its top bar).
 * Nothing until the profile says which are on, so a page never shows and goes; and nothing beside
 * the open tablet sidebar, which lists every page already. Collapsed to one icon an area, the row
 * is the way to an area's other pages, Tools and guides too (owner, 25 December 2026).
 */
function AreaPagesRow({ pageKey }: { pageKey: string }) {
  const { profile, features, waiting } = usePhoneTabs();
  const sidebar = useSidebarNav();
  const listed = useSidebarListsPages();
  const { hasBusiness } = useSpaces();
  const openAreaPage = useOpenAreaPage();
  const facts = { features, country: profile.data?.country, hasBusiness };
  const area =
    waiting || listed
      ? undefined
      : (areaPagesFor(pageKey, profile.data?.enabledPages, facts) ??
        (sidebar ? toolsPagesFor(pageKey, facts) : undefined));
  if (!area) {
    return null;
  }
  return (
    <AreaTabs
      label={`${area.label} pages`}
      items={area.pages}
      activeKey={pageKey}
      onSelect={openAreaPage}
    />
  );
}

/** The person's own two pages (web's `profileTabs`). */
const PROFILE_TABS = [
  { key: "profile", label: SETTINGS.profile },
  { key: "settings", label: SETTINGS.title },
] as const;

type ProfileTab = (typeof PROFILE_TABS)[number]["key"];

/**
 * Profile and Settings side by side, as on web (owner, 25 December 2026). One takes the place of
 * the other, so Back leaves both. Not beside the tablet sidebar, which has a row for each,
 * nor in an example, where both only ask for an account.
 */
function ProfileTabsRow({ active }: { active: ProfileTab }) {
  const sidebar = useSidebarNav();
  const example = useExample();
  const navigation = useNavigation();
  if (sidebar || example) {
    return null;
  }
  const open = () => {
    const other = active === "profile" ? "settings/index" : "profile";
    // Under this page already, where a link opened it: go back to it, not to a second copy.
    if (stackRoutes(navigation).at(-2)?.name === other) {
      router.back();
      return;
    }
    router.replace(active === "profile" ? "/settings" : "/profile");
  };
  return (
    <AreaTabs
      label={`${SETTINGS.profile} pages`}
      items={PROFILE_TABS}
      activeKey={active}
      onSelect={open}
    />
  );
}

/** One element each, as `rows` below. */
const profileRow = <ProfileTabsRow active="profile" />;
const settingsRow = <ProfileTabsRow active="settings" />;

/** One element for each page, so handing the row from the header to the page is no change. */
const rows = new Map<string, ReactElement>();

/**
 * The row for a route's header: `name` is the route's name in its navigator (a tab's file, or a
 * stacked page's path) and `key` a More page's key. Undefined on a page outside the areas, and on
 * one under a page (a group's own page, a Self Assessment source), which has Back to it. Profile
 * and Settings have a row of their own.
 */
export function areaPagesRowFor(name: string, key?: string): ReactElement | undefined {
  if (name === "profile") {
    return profileRow;
  }
  if (name === "settings/index") {
    return settingsRow;
  }
  const pageKey = pageKeyOf(name, key);
  if (pageKey === undefined || rowHomeKey(pageKey) === undefined) {
    return undefined;
  }
  const row = rows.get(pageKey) ?? <AreaPagesRow pageKey={pageKey} />;
  rows.set(pageKey, row);
  return row;
}

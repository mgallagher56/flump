import { router, useSegments } from "expo-router";
import { useCallback } from "react";
import { MORTGAGE_ESTIMATES_KEY, SETTINGS_PAGES } from "./navItems";
import { openTabPathFor, useOpenPage } from "./openPage";
import { useOpenTab } from "./openTab";
import { tabKeyForPath, usePhoneTabs } from "./phoneTabs";

/** The sidebar's own rows beyond the pages: Home at the top, Profile at the foot. */
const SIDEBAR_HOME_KEY = "home";
const SIDEBAR_PROFILE_KEY = "profile";

/** Pages with no row of their own, marked in the sidebar as the page they belong to. */
const BELONGS_TO = new Map([
  [MORTGAGE_ESTIMATES_KEY, "mortgage"],
  ...SETTINGS_PAGES.map((page) => [page.key, "settings"] as const),
]);

/**
 * The pages that open the account pages shared by several pages (`/accounts/<id>`, its edit form,
 * `/accounts/new`, `/accounts/history`), each passing its own sidebar row as `opener`.
 */
export type SharedPageOpener = "home" | "debt" | "mortgage" | "savings" | "pension";
const SHARED_PAGE_OPENERS: ReadonlySet<string> = new Set<SharedPageOpener>([
  "home",
  "debt",
  "mortgage",
  "savings",
  "pension",
]);

/**
 * The param a shared account page carries to name the page that opened it, so the sidebar marks
 * that page, not Accounts. A page under it (the edit form from the account's page) passes it on.
 */
export const OPENER_PARAM = "opener";

function isSharedPageOpener(value: unknown): value is SharedPageOpener {
  return typeof value === "string" && SHARED_PAGE_OPENERS.has(value);
}

/** The `opener` a shared account page was given, if it names a page that opens one. */
export function sharedPageOpener(value: unknown): SharedPageOpener | undefined {
  return isSharedPageOpener(value) ? value : undefined;
}

/** Where the current path sits in the sidebar: its row, and whether it is that row's own page. */
export interface SidebarPlace {
  /** The row's key: "home", a page's key, "settings", "tools", "profile". */
  readonly key: string;
  /**
   * Whether the path is the row's own page (`/savings`, `/settings`, `/page/tools`), not a page
   * under it (`/accounts/history`, `/settings/security`, `/calculators/<slug>`) or one that belongs
   * to it (`/page/mortgage-estimates`). Only there does a tap on the current row do nothing.
   */
  readonly atRoot: boolean;
}

/**
 * The sidebar row the current path belongs to (tablet plan, piece 2), or null where none does
 * (More, the check-in): `/` is Home, a tab route (or a page under it, `/accounts/history`) its
 * page, `/page/<key>` that key, `/settings…` Settings, `/calculators…` Calculators (`tools`, as
 * More names it), `/self-assessment…` Self Assessment, `/imports…` Imports, `/split-costs…` Group expenses,
 * `/business` Business and `/profile` Profile.
 *
 * An account page under `/accounts` is shared by several pages: given the `opener` that pushed it
 * (Pension's pot, Savings' account), it belongs to that page. With none, as from a `flump://`
 * link or the Accounts list, the path decides.
 */
export function sidebarPlace(pathname: string, opener?: unknown): SidebarPlace | null {
  const parts = pathname.split("/").filter((part) => part !== "");
  const [first, second] = parts;
  if (first === undefined) {
    return { key: SIDEBAR_HOME_KEY, atRoot: true };
  }
  const openerKey = sharedPageOpener(opener);
  if (openerKey && first === "accounts" && parts.length > 1) {
    return { key: openerKey, atRoot: false };
  }
  const tabKey = tabKeyForPath(pathname);
  if (tabKey) {
    return { key: tabKey, atRoot: parts.length === 1 };
  }
  switch (first) {
    case "page": {
      if (second === undefined) {
        return null;
      }
      const owner = BELONGS_TO.get(second);
      return owner ? { key: owner, atRoot: false } : { key: second, atRoot: parts.length === 2 };
    }
    case "search":
      return { key: "search", atRoot: parts.length === 1 };
    case "settings":
      return { key: "settings", atRoot: parts.length === 1 };
    // Calculators' own page is `/page/tools`; every `/calculators/<slug>` is a tool under it.
    case "calculators":
      return { key: "tools", atRoot: false };
    // Money guides' own page is `/page/learn`; every `/learn/<slug>` is a guide under it.
    case "learn":
      return { key: "learn", atRoot: false };
    case "self-assessment":
      return { key: "tax", atRoot: false };
    // The imports list is the Imports row's own page; one import's review is under it.
    case "imports":
      return { key: "imports", atRoot: parts.length === 1 };
    // The groups are Group expenses' own page; one group is under it.
    case "split-costs":
      return { key: "splitCosts", atRoot: parts.length === 1 };
    // A group opened by its share link, which may not be one of theirs yet.
    case "split":
      return { key: "splitCosts", atRoot: false };
    case "plan-a-change":
      return { key: "plans", atRoot: parts.length === 1 };
    case "business":
      return { key: "business", atRoot: parts.length === 1 };
    case SIDEBAR_PROFILE_KEY:
      return { key: SIDEBAR_PROFILE_KEY, atRoot: parts.length === 1 };
    default:
      return null;
  }
}

/** The full-screen flows, which hide the sidebar while they run (onboarding, the check-in). */
const FULL_SCREEN_FLOWS: ReadonlySet<string> = new Set(["onboarding", "check-in"]);

/** Whether the sidebar steps aside on this path. */
export function isSidebarHiddenOn(pathname: string): boolean {
  const first = pathname.split("/").find((part) => part !== "");
  return first !== undefined && FULL_SCREEN_FLOWS.has(first);
}

/**
 * Opens a sidebar row. The sidebar's rows are places, not links within a page, so nothing piles up
 * under them: a page that opens as its tab goes back to the one set of tabs and selects it
 * (`useOpenPage`, then `useOpenTab`); Home does the same; any other place (Settings,
 * Calculators, Profile) first closes whatever is stacked over the tabs, then opens on top of them,
 * so Back from it returns to the tabs.
 */
export function useOpenFromSidebar(): (key: string) => void {
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  const { activeKeys, features } = usePhoneTabs();
  const segments = useSegments();
  const within = segments as ReadonlyArray<string>;
  const onTab = within.includes("(tabs)");
  const overBusinessBar = within.includes("business") && !within.includes("(bar)");
  return useCallback(
    (key: string) => {
      if (key === SIDEBAR_HOME_KEY) {
        openTab("/");
        return;
      }
      // A page in a closed area opens stacked (it says it is coming soon), so it is a place too.
      if (openTabPathFor(key, activeKeys, features)) {
        openPage(key);
        return;
      }
      if (overBusinessBar) {
        router.dismissTo("/business");
      }
      if (!onTab) {
        router.dismissAll();
      }
      if (key === SIDEBAR_PROFILE_KEY) {
        router.push("/profile");
        return;
      }
      if (key === "search") {
        router.push("/search");
        return;
      }
      openPage(key);
    },
    [activeKeys, features, onTab, overBusinessBar, openPage, openTab],
  );
}

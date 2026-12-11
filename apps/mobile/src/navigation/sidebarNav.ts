import { router, useSegments } from "expo-router";
import { useCallback } from "react";
import { MORTGAGE_ESTIMATES_KEY } from "./navItems";
import { useOpenPage } from "./openPage";
import { useOpenTab } from "./openTab";
import { tabKeyForPath, tabPathFor, usePhoneTabs } from "./phoneTabs";

/** The sidebar's own rows beyond the pages: Home at the top, Profile at the foot. */
const SIDEBAR_HOME_KEY = "home";
const SIDEBAR_PROFILE_KEY = "profile";

/** Pages that open stacked over another page, marked in the sidebar as the page they belong to. */
const BELONGS_TO = new Map([[MORTGAGE_ESTIMATES_KEY, "mortgage"]]);

/**
 * The sidebar row the current path belongs to (tablet plan, piece 2), or null where none does
 * (More, the check-in): `/` is Home, a tab route (or a page under it, `/accounts/history`) its
 * page, `/page/<key>` that key, `/settings…` Settings, `/calculators…` Calculators (`tools`, as
 * More names it), `/self-assessment…` Self Assessment and `/profile` Profile.
 */
export function sidebarCurrentKey(pathname: string): string | null {
  const parts = pathname.split("/").filter((part) => part !== "");
  const [first, second] = parts;
  if (first === undefined) {
    return SIDEBAR_HOME_KEY;
  }
  const tabKey = tabKeyForPath(pathname);
  if (tabKey) {
    return tabKey;
  }
  switch (first) {
    case "page":
      return second === undefined ? null : (BELONGS_TO.get(second) ?? second);
    case "settings":
      return "settings";
    case "calculators":
      return "tools";
    case "self-assessment":
      return "tax";
    case SIDEBAR_PROFILE_KEY:
      return SIDEBAR_PROFILE_KEY;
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
 * (`useOpenPage`, then `useOpenTab`); Home does the same; any other place (Settings, Connect AI,
 * Calculators, Profile) first closes whatever is stacked over the tabs, then opens on top of them,
 * so Back from it returns to the tabs.
 */
export function useOpenFromSidebar(): (key: string) => void {
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  const { activeKeys } = usePhoneTabs();
  const segments = useSegments();
  const onTab = (segments as ReadonlyArray<string>).includes("(tabs)");
  return useCallback(
    (key: string) => {
      if (key === SIDEBAR_HOME_KEY) {
        openTab("/");
        return;
      }
      if (tabPathFor(key, activeKeys)) {
        openPage(key);
        return;
      }
      if (!onTab) {
        router.dismissAll();
      }
      if (key === SIDEBAR_PROFILE_KEY) {
        router.push("/profile");
        return;
      }
      openPage(key);
    },
    [activeKeys, onTab, openPage, openTab],
  );
}

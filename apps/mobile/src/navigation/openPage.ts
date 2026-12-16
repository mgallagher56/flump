import type { PhoneTabKey } from "@flump/api-contract";
import { router } from "expo-router";
import type { Href } from "expo-router";
import { useCallback } from "react";
import type { RolloutFeatures } from "../data/features";
import { useOpenTab } from "./openTab";
import { isPageInClosedArea } from "./pageSwitches";
import { tabPathFor, usePhoneTabs } from "./phoneTabs";

/**
 * The tab route a page opens as, or undefined when it opens stacked as `/page/<key>`. A page whose area
 * is not open yet (rollout flags) never opens as its tab: `/page/<key>` says it is coming soon.
 */
export function openTabPathFor(
  key: string,
  activeKeys: ReadonlySet<PhoneTabKey>,
  features: RolloutFeatures,
): Href | undefined {
  return isPageInClosedArea(key, { features }) ? undefined : tabPathFor(key, activeKeys);
}

/**
 * Opens a page from More or from a link on another page. A page with a tab route (Accounts, Budget
 * and Pay always, the others while they are on the bar) goes back to the one set of tabs beneath
 * and selects that tab through `useOpenTab`, so there is never a second copy of the tabs. Settings
 * opens its own list; any other page is pushed as `/page/<key>`, so Back returns here. A page whose
 * area is not open yet (rollout flags) is always pushed as `/page/<key>`, which says it is coming
 * soon, never its tab.
 */
export function useOpenPage(): (key: string) => void {
  const { activeKeys, features } = usePhoneTabs();
  const openTab = useOpenTab();
  return useCallback(
    (key: string) => {
      if (key === "settings") {
        router.push("/settings");
        return;
      }
      const tabPath = openTabPathFor(key, activeKeys, features);
      if (tabPath) {
        openTab(tabPath);
        return;
      }
      router.push({ pathname: "/page/[key]", params: { key } });
    },
    [activeKeys, features, openTab],
  );
}

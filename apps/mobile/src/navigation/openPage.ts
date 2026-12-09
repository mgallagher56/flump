import { router } from "expo-router";
import { useCallback } from "react";
import { useOpenTab } from "./openTab";
import { tabPathFor, usePhoneTabs } from "./phoneTabs";

/**
 * Opens a page from More or from a link on another page. A page with a tab route (Accounts, Budget
 * and Pay always, the others while they are on the bar) goes back to the one set of tabs beneath
 * and selects that tab through `useOpenTab`, so there is never a second copy of the tabs. Settings
 * opens its own list; any other page is pushed as `/page/<key>`, so Back returns here.
 */
export function useOpenPage(): (key: string) => void {
  const { activeKeys } = usePhoneTabs();
  const openTab = useOpenTab();
  return useCallback(
    (key: string) => {
      if (key === "settings") {
        router.push("/settings");
        return;
      }
      const tabPath = tabPathFor(key, activeKeys);
      if (tabPath) {
        openTab(tabPath);
        return;
      }
      router.push({ pathname: "/page/[key]", params: { key } });
    },
    [activeKeys, openTab],
  );
}

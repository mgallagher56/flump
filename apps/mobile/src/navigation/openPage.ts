import { router } from "expo-router";
import { useCallback } from "react";
import { tabPathFor, usePhoneTabs } from "./phoneTabs";

/**
 * Opens a page from More or from a link on another page. A page with a tab route (Accounts, Budget
 * and Pay always, the others while they are on the bar) goes back to the one set of tabs beneath
 * and selects that tab: from a stacked page `dismissTo` reuses the tabs already in the stack, where
 * `push`, `navigate` or `replace` would put a second copy on top. Settings opens its own list; any other page is
 * pushed as `/page/<key>`, so Back returns here.
 */
export function useOpenPage(): (key: string) => void {
  const { activeKeys } = usePhoneTabs();
  return useCallback(
    (key: string) => {
      if (key === "settings") {
        router.push("/settings");
        return;
      }
      const tabPath = tabPathFor(key, activeKeys);
      if (tabPath) {
        // From a tab, a plain navigate switches tabs; from a page stacked over the tabs, pop to them.
        if (router.canDismiss()) {
          router.dismissTo(tabPath);
        } else {
          router.navigate(tabPath);
        }
        return;
      }
      router.push({ pathname: "/page/[key]", params: { key } });
    },
    [activeKeys],
  );
}

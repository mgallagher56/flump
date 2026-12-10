import type { PhoneTabKey } from "@flump/api-contract";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { usePhoneTabs } from "./phoneTabs";

/**
 * Whether one of the seven pickable tab routes (`/debt`, `/tax` and the rest) may show its page. Off
 * the bar, switched off or not, the route would open with no tab selected and no Back, so when it
 * is focused the tabs beneath go to Home and the page opens as `/page/<key>` on top, as it does
 * from More. `/page/<key>` sends a key back here only while it is on the bar, so the two cannot
 * loop. Until the profile says which tabs are on the bar, nothing is decided or drawn.
 */
export function useOnBarTab(key: PhoneTabKey): boolean {
  const { activeKeys, waiting } = usePhoneTabs();
  const onBar = activeKeys.has(key);
  useFocusEffect(
    useCallback(() => {
      if (waiting || onBar) {
        return;
      }
      router.navigate("/");
      router.push({ pathname: "/page/[key]", params: { key } });
    }, [waiting, onBar, key]),
  );
  return !waiting && onBar;
}

import type { PhoneTabKey } from "@flump/api-contract";
import { router, useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { areaPagesFor } from "./pageSwitches";
import { areaTabPathFor, usePhoneTabs } from "./phoneTabs";

/**
 * Whether one of the seven pickable tab routes (`/debt`, `/tax` and the rest) may show its page.
 * Arriving at one off the bar, switched off or not, the route would open with no tab selected and
 * no Back, so when it is focused the tabs beneath go to Home and the page opens as `/page/<key>` on
 * top, as it does from More. `/page/<key>` sends a key back here only while it is on the bar, so
 * the two cannot loop.
 *
 * A page counts as on the bar too while its area's first page is, as that tab stands for the area:
 * the row of the area's pages opens it here (`useOpenAreaPage`), with the bar in view. Only a page
 * the row lists does, so a switched-off page still opens stacked, with Back. Until the profile says which tabs are on the bar, nothing is decided or
 * drawn.
 *
 * The redirect is for arriving, not for the bar changing under a page already in view: a page
 * shown while focused stays (with its scroll, sheets and half-typed forms) when the bar loses it,
 * as when a tablet window narrows from the sidebar to the phone's bar (Split View) or the profile's
 * tabs change. The bar then shows no tab selected. Once the page loses focus it is let go, so the
 * next arrival off the bar is redirected again.
 */
export function useOnBarTab(key: PhoneTabKey): boolean {
  const { activeKeys, waiting, profile, features } = usePhoneTabs();
  const focused = useIsFocused();
  const enabledPages = profile.data?.enabledPages;
  const country = profile.data?.country;
  const onBar =
    !waiting &&
    (activeKeys.has(key) ||
      (areaTabPathFor(key, activeKeys) !== undefined &&
        areaPagesFor(key, enabledPages, { features, country })?.pages.some(
          (page) => page.key === key && !page.comingSoon,
        ) === true));
  // Whether the page has been shown since it was last focused (set while rendering, from the
  // previous render's facts, so the bar's change and the keep land in the same render).
  const [kept, setKept] = useState(false);
  if (focused && onBar && !kept) {
    setKept(true);
  } else if (!focused && kept) {
    setKept(false);
  }
  // The redirect reads the keep from a ref, not its dependencies: the keep let go on blur must not
  // run it again while the tab is still leaving (navigation can call it focused for that moment).
  const keptRef = useRef(kept);
  useEffect(() => {
    keptRef.current = kept;
  }, [kept]);
  useFocusEffect(
    useCallback(() => {
      if (waiting || onBar || keptRef.current) {
        return;
      }
      router.navigate("/");
      router.push({ pathname: "/page/[key]", params: { key } });
    }, [waiting, onBar, key]),
  );
  return onBar || (focused && kept);
}

import type { Href } from "expo-router";
import { router, useSegments } from "expo-router";
import { useCallback } from "react";

/**
 * Opens a tab route (`/budget`, `/pay?edit=1`, `/accounts` and the rest) in the one set of tabs.
 * On a tab, a plain `navigate` switches tabs. On a page stacked over the tabs, `dismissTo` pops back
 * to the tabs beneath and selects the tab, with its params; `navigate` or `push` there would put a
 * second set of tabs on top. Which one is decided by whether the current screen is inside `(tabs)`,
 * not by `router.canDismiss()`: that is also true when the root stack has history (a warm
 * `flump://auth/callback` leaves two `(app)` routes), and on a tab `dismissTo` then goes to the
 * tab navigator, which ignores it.
 */
export function useOpenTab(): (href: Href) => void {
  const segments = useSegments();
  const onTab = (segments as ReadonlyArray<string>).includes("(tabs)");
  return useCallback(
    (href: Href) => {
      if (onTab) {
        router.navigate(href);
      } else {
        router.dismissTo(href);
      }
    },
    [onTab],
  );
}

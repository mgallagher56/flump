import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { trackAppPageView } from "~/services/analytics";

/**
 * Counting visits (privacy notice 0.11): one page view for the page the app loads on, then one
 * for each move to another path. The tracker sends nothing by itself (`data-auto-track="false"`);
 * this is where the app's views come from, through the hook `entry.client.tsx` installs. A change
 * of query or hash alone is not a new page, and the same path is never sent twice in a row (React's
 * development double effects included). Does nothing when the tracker is not on the page.
 */
export function useCountPageViews(): void {
  const { pathname } = useLocation();
  const lastSent = useRef<string | null>(null);
  useEffect(() => {
    if (lastSent.current === pathname) {
      return;
    }
    trackAppPageView(pathname, lastSent.current === null);
    lastSent.current = pathname;
  }, [pathname]);
}

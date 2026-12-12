import { NavigationRouteContext } from "expo-router/react-navigation";
import { useContext, useSyncExternalStore } from "react";

/**
 * The pages that run wide (tablet plan, piece 3), by route key, as `scrollingTitle.ts` keeps the
 * titles. A `Screen` whose own layout came out wide claims its route while it is shown, with the
 * room either side of its content it worked out from its own width, so what is drawn above it (the
 * header, the saved figures notice, changes to check) takes that same room rather than deciding
 * "wide" again from another width. A page in its one column, a sheet and a page under 840 claim
 * nothing, so they can never clear a wide page's claim.
 *
 * Each claim is its own: two wide Screens on one route (a page being replaced by the next) each
 * take back only their own, and the route stays wide while either is shown. The latest claim still
 * shown is the one read.
 */
const claims = new Map<string, Map<object, number>>();
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

/**
 * A wide page on this route, `side` points either side of its content, until the returned
 * function takes this claim (and only this one) back.
 */
export function claimWideRoute(routeKey: string, side: number): () => void {
  const token = {};
  let onRoute = claims.get(routeKey);
  if (onRoute === undefined) {
    onRoute = new Map();
    claims.set(routeKey, onRoute);
  }
  onRoute.set(token, side);
  notify();
  return () => {
    const now = claims.get(routeKey);
    if (now === undefined || !now.delete(token)) {
      return;
    }
    if (now.size === 0) {
      claims.delete(routeKey);
    }
    notify();
  };
}

/** The side of the latest wide claim still shown on this route; null when none is. */
function wideSideOf(routeKey: string | undefined): number | null {
  const onRoute = routeKey === undefined ? undefined : claims.get(routeKey);
  if (onRoute === undefined) {
    return null;
  }
  let latest: number | null = null;
  for (const side of onRoute.values()) {
    latest = side;
  }
  return latest;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The room either side of a wide page's content on this route (the one given: a header is handed
 * its route's key; or the route this is drawn in), as the page itself worked it out. Null where
 * the page is not wide, or outside a navigator (a test, the dev gallery): then the one column.
 */
export function useRouteWideSide(routeKey?: string): number | null {
  const around = useContext(NavigationRouteContext)?.key;
  const key = routeKey ?? around;
  return useSyncExternalStore(subscribe, () => wideSideOf(key));
}

import { NavigationRouteContext } from "expo-router/react-navigation";
import { useContext, useSyncExternalStore } from "react";
import type { PageColumn } from "../theme/pageColumn";

/**
 * The pages that run wide (tablet plan, piece 3), by route key, as `scrollingTitle.ts` keeps the
 * titles. A wide `Screen` puts its route here while it is shown, so what is drawn above it (the
 * header, the saved figures notice, changes to check) lines up with its wider column. A sheet never
 * does: it is narrower than the page under it and must not move that page's header.
 */
const wideRoutes = new Set<string>();
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

/** The page on this route says which column it runs in; null when it goes. */
export function setRouteColumn(routeKey: string, column: PageColumn | null): void {
  const wide = column === "wide";
  if (wideRoutes.has(routeKey) === wide) {
    return;
  }
  if (wide) {
    wideRoutes.add(routeKey);
  } else {
    wideRoutes.delete(routeKey);
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The column of the page on this route: the one given (a header is handed its route's key), or the
 * route this is drawn in. "column" outside a navigator (a test, the dev gallery).
 */
export function useRouteColumn(routeKey?: string): PageColumn {
  const around = useContext(NavigationRouteContext)?.key;
  const key = routeKey ?? around;
  return useSyncExternalStore(subscribe, () =>
    key !== undefined && wideRoutes.has(key) ? "wide" : "column",
  );
}

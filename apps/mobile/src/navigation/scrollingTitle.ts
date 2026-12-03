import { NavigationRouteContext } from "expo-router/react-navigation";
import { useContext, useSyncExternalStore } from "react";

/**
 * The page titles that scroll with their page rather than sit in the sticky header (`AppHeader` at
 * large text, M1 step 5 round 2: three title lines took about 40% of the screen). The header hands
 * its title over here under its route's key, and that route's `Screen` draws it at the top of its
 * scroll content, as web's page title and iOS's large title scroll away under the bar.
 */
const titles = new Map<string, string>();
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

/** The header hands its route's title to the page (a string), or takes it back (null). */
export function setScrollingTitle(routeKey: string, title: string | null): void {
  if ((titles.get(routeKey) ?? null) === title) {
    return;
  }
  if (title === null) {
    titles.delete(routeKey);
  } else {
    titles.set(routeKey, title);
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The title this page draws at the top of its content, or null while the header keeps it. */
export function useScrollingTitle(): string | null {
  // The page's route; none outside a navigator (a test, the dev gallery), where nothing scrolls.
  const key = useContext(NavigationRouteContext)?.key;
  return useSyncExternalStore(subscribe, () =>
    key === undefined ? null : (titles.get(key) ?? null),
  );
}

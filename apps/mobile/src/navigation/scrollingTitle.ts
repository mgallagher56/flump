import { NavigationRouteContext } from "expo-router/react-navigation";
import { createContext, useCallback, useContext, useLayoutEffect, useState } from "react";
import type { ReactElement } from "react";
import type { OrbArea } from "../components/OrbGroup/OrbGroup.styles";
import { InSheetContext } from "../components/SheetModal/inSheet";

/** How the title is drawn at the top of its page. */
export interface ScrollingTitleLook {
  /** The page's area, where its orbs are drawn beside the title. */
  orbArea?: OrbArea;
  /** A larger title under a band of orbs (`PageTitle`). */
  large?: boolean;
  /** The header's buttons are right above the title, so it starts with no space of its own. */
  underButtons?: boolean;
  /** The row of the area's pages (`areaPagesRowFor`), drawn above the title and scrolled with it. */
  areaPages?: ReactElement;
}

export interface ScrollingTitle extends ScrollingTitleLook {
  title: string;
}

/**
 * The page titles that scroll with their page rather than sit in the sticky header (`AppHeader`).
 * The header hands its title and orbs over here under its route's key, and that route's `Screen`
 * draws them at the top of its scroll content, as web's page title and iOS's large title scroll
 * away under the bar. The page says when its title has gone under the bar (`setTitleFolded`), and
 * the header then shows the name in the bar.
 */
const titles = new Map<string, ScrollingTitle>();
/** The routes whose title has scrolled up under the bar. */
const folded = new Set<string>();
/** How many things on each route ask the header to keep its title. */
const kept = new Map<string, number>();
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

/** The header hands its route's title to the page (a string), or takes it back (null). */
export function setScrollingTitle(
  routeKey: string,
  title: string | null,
  { orbArea, large = false, underButtons = false, areaPages }: ScrollingTitleLook = {},
): void {
  const now = titles.get(routeKey);
  if (title === null) {
    if (titles.delete(routeKey)) {
      notify();
    }
    return;
  }
  if (
    now?.title === title &&
    now.orbArea === orbArea &&
    now.large === large &&
    now.underButtons === underButtons &&
    now.areaPages === areaPages
  ) {
    return;
  }
  titles.set(routeKey, { title, orbArea, large, underButtons, areaPages });
  notify();
}

/** The page says whether its title has scrolled up under the bar. */
export function setTitleFolded(routeKey: string, isFolded: boolean): void {
  if (folded.has(routeKey) === isFolded) {
    return;
  }
  if (isFolded) {
    folded.add(routeKey);
  } else {
    folded.delete(routeKey);
  }
  notify();
}

/**
 * What `read` finds here, followed as it changes. It listens from a layout effect, not
 * `useSyncExternalStore`, which listens only after the first paint: the header and the page tell
 * each other where the title goes in layout effects, so a page is never painted without its title.
 */
function useFollowed<T>(read: () => T): T {
  const [value, setValue] = useState(read);
  useLayoutEffect(() => {
    const update = () => setValue(read);
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, [read]);
  return value;
}

/** The title this page draws at the top of its content, or null while the header keeps it. */
export function useScrollingTitle(): ScrollingTitle | null {
  // The page's route; none outside a navigator (a test, the dev gallery), where nothing scrolls.
  const key = useContext(NavigationRouteContext)?.key;
  const inSheet = useContext(InSheetContext);
  return useFollowed(
    useCallback(
      () => (key === undefined || inSheet ? null : (titles.get(key) ?? null)),
      [key, inSheet],
    ),
  );
}

/**
 * While `keep`, the header above this page keeps its title: a page that does not scroll as one (a
 * list, or panes side by side) would leave the title standing under the bar, and a notice above the
 * page would come before its title.
 */
export function useKeepTitleInHeader(keep: boolean): void {
  const key = useContext(NavigationRouteContext)?.key;
  // Before the first paint, so the title never moves from one place to the other.
  useLayoutEffect(() => {
    if (key === undefined || !keep) {
      return;
    }
    kept.set(key, (kept.get(key) ?? 0) + 1);
    notify();
    return () => {
      const left = (kept.get(key) ?? 1) - 1;
      if (left > 0) {
        kept.set(key, left);
      } else {
        kept.delete(key);
      }
      notify();
    };
  }, [key, keep]);
}

/** Whether the page asks this route's header to keep its title. */
export function useTitleKept(routeKey: string | undefined): boolean {
  return useFollowed(useCallback(() => routeKey !== undefined && kept.has(routeKey), [routeKey]));
}

/** Whether this route's title has scrolled up under the bar. */
export function useTitleFolded(routeKey: string | undefined): boolean {
  return useFollowed(useCallback(() => routeKey !== undefined && folded.has(routeKey), [routeKey]));
}

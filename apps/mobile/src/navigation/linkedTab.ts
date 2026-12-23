import { PHONE_TAB_KEYS } from "@flump/api-contract";
import type { PhoneTabKey } from "@flump/api-contract";
import { useEffect } from "react";
import { barePath } from "./appLink";
import { isAlwaysTabRoute, isShownOnTab, tabKeyForPath, usePhoneTabs } from "./phoneTabs";

const ONE_PART = /^([^/?#]+)\/?(\?.*)?$/;

/**
 * The pages that open as their tab, as last known: links arrive outside React. Null until the
 * profile has said. Never cleared: `/debt` and `/page/debt` each send an out of date answer on to
 * the right one.
 */
let tabKeys: ReadonlySet<PhoneTabKey> | null = null;

/** Tells links which pages open as their tab. Called once, by the signed-in stack. */
export function useTabsForLinks(): void {
  const { activeKeys, waiting, profile, features } = usePhoneTabs();
  const enabledPages = profile.data?.enabledPages;
  const country = profile.data?.country;
  useEffect(() => {
    if (!waiting) {
      tabKeys = new Set(
        PHONE_TAB_KEYS.filter((key) =>
          isShownOnTab(key, activeKeys, enabledPages, { features, country }),
        ),
      );
    }
  }, [activeKeys, waiting, enabledPages, features, country]);
}

/**
 * `/page/<key>` for a link to a page's tab route (`flump://debt`) while that page is off the bar;
 * undefined for every other link.
 *
 * The tab route would send it there itself (`useOnBarTab`), but only once it is in view: the page
 * the person was on is taken away for a tab that draws nothing, and at once the page is pushed over
 * that. An Android phone was seen left on the empty tab. Sent straight there, the page opens in one
 * step, over the page the person was on.
 */
export function offBarPagePath(path: string): string | undefined {
  const [, first, query = ""] = ONE_PART.exec(barePath(path)) ?? [];
  const key = first === undefined ? undefined : tabKeyForPath(`/${first}`);
  return key === undefined || tabKeys === null || isAlwaysTabRoute(key) || tabKeys.has(key)
    ? undefined
    : `/page/${key}${query}`;
}

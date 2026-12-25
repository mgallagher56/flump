import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { AppHeader } from "../components/AppHeader/AppHeader";
import type { RolloutFeatures } from "../data/features";
import { areaPagesRowFor } from "./areaPages";
import { orbAreaFor } from "./orbArea";
import { pageHelpFor } from "./pageHelp";
import { isMoreRowListed } from "./pageSwitches";
import { useSidebarNav } from "./sidebarMode";
import { sidebarPlace } from "./sidebarNav";
import { useStackScreenOptions } from "./stackOptions";
import type { StackHeaderProps } from "./stackOptions";

/*
 * The signed-in stack's header. Apart from `stackOptions`, which the signed-out calculators also
 * use: they must not reach the sidebar (and so the session and the API) through it.
 */

/** A More page's key from its route's params (`page/[key]`). */
const pageKey = (params: { key?: unknown } | undefined): string | undefined => {
  const key = params?.key;
  return typeof key === "string" ? key : undefined;
};

/** The path a route of the signed-in stack opens at: "settings/index" is `/settings`, "page/[key]" its key. */
function routePath(name: string, params: { key?: unknown } | undefined): string {
  const key = pageKey(params);
  const path = name.replace(/\/index$/, "").replace("[key]", key ?? "");
  return `/${path}`;
}

/**
 * Pages whose title scrolls with the page even where the header keeps other titles (under the
 * offline notice), by path: pinned, it takes room the page needs above the keyboard. Mortgage estimates' title wraps to two lines beside its orbs and
 * hid the tools' results (S22 device check).
 */
const TITLE_ALWAYS_SCROLLS: ReadonlySet<string> = new Set(["/page/mortgage-estimates"]);

/**
 * The same, but only in a window wider than it is tall, where the keyboard leaves the least room. On an iPad mini on its side, Send feedback's pinned title left 171 points above the
 * keyboard for a message box and Send button that need 212, so Send was half covered (iPad device
 * pass, 21 December 2026).
 */
const TITLE_SCROLLS_IN_LANDSCAPE: ReadonlySet<string> = new Set(["/feedback"]);

/** Whether the page was opened straight from the tabs, as the sidebar opens it, not from another page. */
export function isRightOverTabs(
  routes: ReadonlyArray<{ readonly key: string; readonly name: string }>,
  routeKey: string,
): boolean {
  return routes[routes.findIndex(({ key }) => key === routeKey) - 1]?.name === "(tabs)";
}

/**
 * The signed-in pages stacked over the tabs draw the tabs' own header, with Back, not the
 * platform's (device check, 26 November 2026). A page opened cold by a link still has the tabs
 * beneath (`anchor`), so Back is always there. `features` are the areas open to the person and
 * `profile` holds the pages they have on and their country: a page with no sidebar row keeps its Back.
 */
export function useSignedInStackOptions(
  features: RolloutFeatures = null,
  profile?: {
    readonly enabledPages?: ReadonlyArray<string> | null;
    readonly country?: string | null;
  } | null,
) {
  const enabledPages = profile?.enabledPages;
  const country = profile?.country;
  const base = useStackScreenOptions();
  // Beside the tablet sidebar a row is a place, not a page you came from: its own page (Settings,
  // Calculators, Profile) has no Back, since the sidebar is how you move between places. A page under
  // it keeps Back to it. Pushed over the tabs, those pages would otherwise show a Back arrow to
  // whichever tab was underneath (device pass, 20 December 2026). Opened from another page
  // (Settings' Connect AI row), it has Back to that page, as the rows beside it do.
  const sidebar = useSidebarNav();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  return useMemo(
    () => ({
      ...base,
      header: (props: StackHeaderProps) => {
        const { options, navigation, route, back } = props;
        const path = routePath(route.name, route.params);
        const place = sidebar ? sidebarPlace(path) : null;
        const isSidebarPlace =
          place?.atRoot === true &&
          isMoreRowListed(place.key, enabledPages, { features, country }) &&
          isRightOverTabs(navigation.getState().routes, route.key);
        return (
          <AppHeader
            title={typeof options.title === "string" ? options.title : ""}
            onBack={back && !isSidebarPlace ? () => navigation.goBack() : undefined}
            orbArea={orbAreaFor(route.name, pageKey(route.params))}
            help={pageHelpFor(route.name, pageKey(route.params))}
            areaPages={areaPagesRowFor(route.name, pageKey(route.params))}
            routeKey={route.key}
            largeTitle={path === "/page/tools"}
            titleAlwaysScrolls={
              TITLE_ALWAYS_SCROLLS.has(path) || (landscape && TITLE_SCROLLS_IN_LANDSCAPE.has(path))
            }
          />
        );
      },
    }),
    [base, sidebar, landscape, features, enabledPages, country],
  );
}

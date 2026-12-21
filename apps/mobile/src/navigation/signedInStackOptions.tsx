import { useMemo } from "react";
import { AppHeader } from "../components/AppHeader/AppHeader";
import { orbAreaFor } from "./orbArea";
import { pageHelpFor } from "./pageHelp";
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
 * Pages whose title scrolls with the page at every text size, by path: pinned, it takes room the
 * page needs above the keyboard. Mortgage estimates' title wraps to two lines beside its orbs and
 * hid the tools' results (S22 device check). On an iPad mini on its side, Send feedback's left 171
 * points above the keyboard for a message box and Send button that need 212, so Send was half
 * covered (iPad device pass, 21 December 2026).
 */
const TITLE_ALWAYS_SCROLLS: ReadonlySet<string> = new Set([
  "/page/mortgage-estimates",
  "/feedback",
]);

/**
 * The signed-in pages stacked over the tabs draw the tabs' own header, with Back, not the
 * platform's (device check, 26 November 2026). A page opened cold by a link still has the tabs
 * beneath (`anchor`), so Back is always there.
 */
export function useSignedInStackOptions() {
  const base = useStackScreenOptions();
  // Beside the tablet sidebar a row is a place, not a page you came from: its own page (Settings,
  // Calculators, Profile) has no Back, since the sidebar is how you move between places. A page under
  // it keeps Back to it. Pushed over the tabs, those pages would otherwise show a Back arrow to
  // whichever tab was underneath (device pass, 20 December 2026).
  const sidebar = useSidebarNav();
  return useMemo(
    () => ({
      ...base,
      header: ({ options, navigation, route, back }: StackHeaderProps) => (
        <AppHeader
          title={typeof options.title === "string" ? options.title : ""}
          onBack={
            back && !(sidebar && sidebarPlace(routePath(route.name, route.params))?.atRoot)
              ? () => navigation.goBack()
              : undefined
          }
          orbArea={orbAreaFor(route.name, pageKey(route.params))}
          help={pageHelpFor(route.name, pageKey(route.params))}
          routeKey={route.key}
          titleAlwaysScrolls={TITLE_ALWAYS_SCROLLS.has(routePath(route.name, route.params))}
        />
      ),
    }),
    [base, sidebar],
  );
}

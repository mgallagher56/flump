import { router, useGlobalSearchParams, usePathname, useSegments } from "expo-router";
import { useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import {
  SafeAreaCornerAdaptedInsetsContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import type { Metrics } from "react-native-safe-area-context";
import { Sidebar } from "../components/Sidebar/Sidebar";
import { SIDEBAR_BORDER_WIDTH, sidebarColumnWidth } from "../components/Sidebar/Sidebar.styles";
import { useWaitingImports } from "../data/imports";
import { profileEmploymentType, profileFullName } from "../data/profile";
import { PageAreaWidthContext } from "../theme/pageColumn";
import { exampleMenuPages, isPlusTagged, useExample } from "./exampleMode";
import { BUSINESS_PAGES, BUSINESS_TABS, MORE_FOOTER } from "./navItems";
import { moreEntries, moreFooterEntries } from "./pageSwitches";
import type { MoreEntry } from "./pageSwitches";
import { usePhoneTabs } from "./phoneTabs";
import { openQuickActionsSettings, useOpenQuickAction } from "./quickActions";
import { useShell } from "./shell";
import { SidebarMenuContext, useSidebarMenuRegistry } from "./sidebarMenu";
import type { SidebarMenu } from "./sidebarMenu";
import {
  SidebarModeContext,
  SidebarRailContext,
  useSidebarRailState,
  useSidebarWidth,
} from "./sidebarMode";
import { isSidebarHiddenOn, OPENER_PARAM, sidebarPlace, useOpenFromSidebar } from "./sidebarNav";
import { SpaceSwitchHere, useInBusiness, useSpaces } from "./spaces";

const styles = StyleSheet.create({ area: { flex: 1 } });

const NONE: ReadonlyArray<MoreEntry> = [];

/** A business's pages in the sidebar, Home aside, which has its own row. */
const BUSINESS_ENTRIES: ReadonlyArray<MoreEntry> = [
  ...BUSINESS_TABS.filter((tab) => tab.key === "costs" || tab.key === "payments"),
  ...BUSINESS_PAGES,
].map((page) => ({ ...page, kind: "row", pageKey: page.key }));
const BUSINESS_FOOTER = MORE_FOOTER.filter((page) => page.key === "settings");

/** The business's page a path is on, by its key. */
const businessKeyFor = (pathname: string): string =>
  BUSINESS_ENTRIES.find((page) => page.key === pathname.split("/")[2])?.key ?? "home";

/** Opens a row of the business's sidebar: a tab beside the others, or a page with Back to them. */
function openFromBusiness(key: string, onBar: boolean): void {
  const openTab = onBar ? router.navigate : router.dismissTo;
  const openOverBar = onBar ? router.push : router.replace;
  switch (key) {
    case "costs":
      openTab("/business/costs");
      return;
    case "payments":
      openTab("/business/payments");
      return;
    case "money-in":
      openOverBar("/business/money-in");
      return;
    case "dates":
      openOverBar("/business/dates");
      return;
    case "people":
      openOverBar("/business/people");
      return;
    case "profile":
      router.push("/profile");
      return;
    case "settings":
      router.push("/settings");
      return;
    default:
      openTab("/business");
  }
}
const ZERO = { top: 0, right: 0, bottom: 0, left: 0 } as const;

/** The sidebar with the person's pages and More's handlers, beside the pages. */
function SidebarNav({
  shown,
  menu,
  pathname,
  rail,
  onRailChange,
  children,
}: {
  shown: boolean;
  rail: boolean;
  onRailChange: (rail: boolean) => void;
  menu: SidebarMenu | null;
  pathname: string;
  children: ReactNode;
}) {
  const shell = useShell();
  const example = useExample();
  const { profile, features, waiting: pagesUnknown } = usePhoneTabs();
  const imports = useWaitingImports({ features, online: shown && !shell.offline });
  const openFromSidebar = useOpenFromSidebar();
  const openQuickAction = useOpenQuickAction();
  const { hasBusiness, menuWaiting } = useSpaces();
  // The rows wait once, as the app opens: a business brings the switch, and on its own pages other
  // rows. Once drawn they stay, as a later first read (Business switched on in Settings, or the app
  // back online) would otherwise empty a menu in use.
  const [drawn, setDrawn] = useState(false);
  const waiting = !drawn && menuWaiting;
  if (!drawn && !waiting) {
    setDrawn(true);
  }
  // The page rows can come later than the rest, when the profile is late, and then stay too.
  const [listed, setListed] = useState(false);
  const pagesWaiting = !listed && (waiting || pagesUnknown);
  if (!listed && !pagesWaiting) {
    setListed(true);
  }
  const inBusiness = useInBusiness();
  const onBar = (useSegments() as ReadonlyArray<string>).includes("(bar)");
  const data = profile.data;
  const selfEmployed = profileEmploymentType(data) === "self-employed";
  const enabledPages = data?.enabledPages;
  const country = data?.country;
  // As the tab bar, no pages until the profile says which are on, so the defaults never flash.
  const entries = useMemo(
    () =>
      pagesWaiting
        ? NONE
        : moreEntries(enabledPages, { selfEmployed, features, country, hasBusiness }),
    [pagesWaiting, enabledPages, selfEmployed, features, country, hasBusiness],
  );
  const footerPages = useMemo(
    () => [
      ...moreFooterEntries({ selfEmployed, features, country }),
      ...exampleMenuPages(example, features),
    ],
    [selfEmployed, features, country, example],
  );
  // A shared account page is marked as the page that opened it, named by its own `opener` param.
  const opener = useGlobalSearchParams()[OPENER_PARAM];
  const place = inBusiness
    ? { key: businessKeyFor(pathname), atRoot: true }
    : sidebarPlace(pathname, opener);
  return (
    <Sidebar
      shown={shown}
      rail={rail}
      onRailChange={onRailChange}
      entries={inBusiness ? BUSINESS_ENTRIES : entries}
      waiting={waiting}
      footerPages={inBusiness ? BUSINESS_FOOTER : footerPages}
      waitingImports={imports.waiting}
      plusTagged={isPlusTagged(example, features)}
      currentKey={place?.key ?? null}
      currentAtRoot={place?.atRoot ?? false}
      onOpen={inBusiness ? (key) => openFromBusiness(key, onBar) : openFromSidebar}
      profileName={profileFullName(data)}
      hasPlusLook={data?.plusLook}
      // The in-app Send feedback form, as More opens it; the note's source is `mobile.sidebar`.
      onSendFeedback={() => router.push("/feedback?from=sidebar")}
      onSearch={
        !inBusiness && features?.includes("helpCentre") === true
          ? () => openFromSidebar("search")
          : undefined
      }
      onSignOut={shell.signOut}
      menu={menu}
      onQuickAction={openQuickAction}
      onChooseQuickActions={inBusiness ? undefined : openQuickActionsSettings}
      spaceSwitch={
        hasBusiness ? (
          <SpaceSwitchHere current={inBusiness ? "business" : "personal"} compact={rail} />
        ) : undefined
      }
    >
      {children}
    </Sidebar>
  );
}

/**
 * The signed-in app's frame (tablet plan, piece 2). On a window wide enough, less its side safe
 * areas, for the sidebar at the text size in use and the pages beside it (`useSidebarWidth`), the
 * sidebar sits to the left of the pages, and stays while pages are pushed; the full-screen flows
 * (onboarding, the check-in) hide it. Narrower, the pages fill the window and the tabs draw their
 * bar, as on a phone. The pages are always the same child
 * here, so a turn or a Split View resize switches between the two with the current page kept.
 *
 * The pages sit in their own safe area provider: beside the sidebar the window's left safe area is
 * the sidebar's, so a page must not pad it again, and `PageAreaWidthContext` gives headers and
 * notices the width the pages fill. The focused page's quick actions menu reaches the sidebar's Add
 * through `SidebarMenuContext`.
 */
export function SidebarFrame({ children }: { children: ReactNode }) {
  const wide = useSidebarWidth();
  const pathname = usePathname();
  const shown = wide && !isSidebarHiddenOn(pathname);
  const [rail, setRail] = useSidebarRailState(sidebarPlace(pathname)?.key === "settings");
  const { menu, registry } = useSidebarMenuRegistry();
  const window = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext) ?? ZERO;
  const cornerInsets = useContext(SafeAreaCornerAdaptedInsetsContext);
  // The pages start past the sidebar, its left safe area and the hairline at its edge.
  const areaLeft = shown
    ? insets.left + sidebarColumnWidth(window.fontScale, rail) + SIDEBAR_BORDER_WIDTH
    : 0;
  const areaWidth = Math.max(0, window.width - areaLeft);
  // Only the first frame's: the provider measures its own place on the screen after that.
  const [initialMetrics] = useState<Metrics>(() => ({
    insets: { ...insets, left: shown ? 0 : insets.left },
    frame: { x: areaLeft, y: 0, width: areaWidth, height: window.height },
    // With no sidebar the pages start in the window's own corner, under a resized iPad window's
    // buttons: without these the header's first frame drew beneath them.
    ...(cornerInsets && !shown
      ? {
          verticalCornerAdaptedInsets: cornerInsets.vertical,
          horizontalCornerAdaptedInsets: cornerInsets.horizontal,
        }
      : null),
  }));
  return (
    // The window is wide enough for the sidebar (`wide`), whether or not it shows: during the
    // check-in and onboarding it is hidden, but those are stacked screens with no plus, no menu
    // button and no tab bar of their own, so pages reading sidebar mode there change nothing.
    <SidebarModeContext.Provider value={wide}>
      <SidebarRailContext.Provider value={rail}>
        <SidebarMenuContext.Provider value={registry}>
          <SidebarNav
            shown={shown}
            rail={rail}
            onRailChange={setRail}
            menu={menu}
            pathname={pathname}
          >
            <SafeAreaProvider initialMetrics={initialMetrics} style={styles.area}>
              <PageAreaWidthContext.Provider value={shown ? areaWidth : null}>
                {children}
              </PageAreaWidthContext.Provider>
            </SafeAreaProvider>
          </SidebarNav>
        </SidebarMenuContext.Provider>
      </SidebarRailContext.Provider>
    </SidebarModeContext.Provider>
  );
}

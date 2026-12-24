import { useIsFocused } from "expo-router";
import { useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { ExampleSwitch } from "../components/ExampleSwitch/ExampleSwitch";
import type { ExampleSwitchProps } from "../components/ExampleSwitch/ExampleSwitch";
import { QuickActionsButton } from "../components/QuickActionsButton/QuickActionsButton";
import {
  quickActionsGap,
  quickActionsRoom,
} from "../components/QuickActionsButton/QuickActionsButton.styles";
import { useKeyboardShown } from "../device/keyboardInset";
import { useTheme } from "../theme/ThemeProvider/ThemeProvider";
import { useExample } from "./exampleMode";
import {
  PageActionsContext,
  QuickActionsRoomContext,
  QuickActionsRoomFilledContext,
  QuickActionsScrollContext,
  usePageActionsRegistry,
} from "./pageActions";
import { usePhoneTabs } from "./phoneTabs";
import {
  openQuickActionsSettings,
  resolveMobileQuickActions,
  useOpenQuickAction,
} from "./quickActions";
import { useScrollingDown } from "./scrollingDown";
import { useShell } from "./shell";
import { useReportSidebarMenu } from "./sidebarMenu";
import type { SidebarMenu } from "./sidebarMenu";
import { useSidebarNav } from "./sidebarMode";

const styles = StyleSheet.create({ page: { flex: 1 } });

export interface QuickActionsHostProps {
  /**
   * What the plus sits above at the bottom of the host: the tab bar's height (its safe area
   * included) under the tabs, the bottom safe area on a stacked page. Null until the bar has been
   * measured: the plus is not drawn before its place is known.
   */
  under: number | null;
  /**
   * The page runs down over `under` (a stacked page, which has no tab bar), so its content needs
   * that much more room below to scroll clear of the plus. Under the tabs the page ends at the bar.
   */
  pageReachesBottom?: boolean;
  /**
   * A business's pages: the menu holds only what they add to the business, never the person's own
   * quick actions. A page with nothing to add has no plus.
   */
  business?: boolean;
  children: ReactNode;
}

/** The switch, told whether this host's page is the one in view. */
function HostSwitch(props: ExampleSwitchProps) {
  return <ExampleSwitch {...props} inFront={useIsFocused()} />;
}

/**
 * Where the plus lives (Marc, 10 Dec 2026 build spec): the tabs layout and a stacked page each wrap
 * their pages in one. It holds the focused page's own actions (`usePageActions`), gives scrolling
 * pages room below their content for the plus (`QuickActionsRoomContext`), and draws the plus over
 * the pages with the person's quick actions from the live or cached profile, less any the page's
 * own actions repeat. Offline every action writes (the pages hide their add buttons offline the
 * same way), so there is no plus; nor while the profile is first being read, as the tab bar waits;
 * nor while the keyboard is open, where it could cover the field being typed in (WCAG 2.4.11);
 * nor while the page shows a step by step task of its own (`usePlusHeld`).
 * While the menu is open the pages are hidden from screen readers, so focus stays in the menu. The
 * menu is open only while the plus is drawn: hiding the plus closes it, so a plus drawn again
 * later starts closed and the pages are read again. The plus fades while the page scrolls down and is
 * back when it stops or turns upwards (STYLE-GUIDE 11.1). With the tablet sidebar (`useSidebarNav`) there
 * is no plus and no room below the page: while this host's screen is focused it hands the same
 * menu to the sidebar's Add (`useReportSidebarMenu`), under the same rules.
 *
 * While somebody looks around with an example there is nothing to add, so the switch between
 * examples (`ExampleSwitch`) floats here in place of the plus.
 */
export function QuickActionsHost({
  under,
  pageReachesBottom = false,
  business = false,
  children,
}: QuickActionsHostProps) {
  const theme = useTheme();
  const example = useExample();
  const insets = useContext(SafeAreaInsetsContext);
  const [switchHeight, setSwitchHeight] = useState(0);
  const shell = useShell();
  const { profile, features, waiting } = usePhoneTabs();
  const { actions, registry, held } = usePageActionsRegistry();
  const openQuickAction = useOpenQuickAction();
  const keyboardShown = useKeyboardShown();
  const [menuOpen, setMenuOpen] = useState(false);
  const { down, onScroll } = useScrollingDown();
  const sidebar = useSidebarNav();
  // Whether a plus would show here; with the sidebar, whether its Add is offered for this page.
  const nothingToAdd = business && actions.length === 0;
  const offered =
    !example && !shell.offline && !waiting && !keyboardShown && !held && !nothingToAdd;
  const shown = offered && !sidebar;
  // The open state cannot outlive the plus: set back as the plus goes, not when it comes back.
  if (!shown && menuOpen) {
    setMenuOpen(false);
  }
  const open = shown && menuOpen;
  const quickActions = useMemo(() => {
    if (business) {
      return [];
    }
    const repeated = new Set(actions.flatMap((action) => (action.sameAs ? [action.sameAs] : [])));
    return resolveMobileQuickActions(profile.data, features).filter((key) => !repeated.has(key));
  }, [business, actions, profile.data, features]);
  const sidebarMenu = useMemo<SidebarMenu | null>(
    () => (sidebar && offered ? { pageActions: actions, quickActions } : null),
    [sidebar, offered, actions, quickActions],
  );
  useReportSidebarMenu(sidebarMenu);
  // In an example the switch between examples has the plus's place, on the tablet layout too, where
  // no tab bar is under it.
  const switchUnder = sidebar && !pageReachesBottom ? (insets?.bottom ?? 0) : under;
  const switchShown = example !== null && !waiting && !keyboardShown && switchUnder !== null;
  const drawnUnder = pageReachesBottom || sidebar ? ((example ? switchUnder : under) ?? 0) : 0;
  const drawnHeight = quickActionsGap(theme) + switchHeight;
  const room = shown
    ? quickActionsRoom(theme) + drawnUnder
    : switchShown
      ? drawnHeight + drawnUnder
      : 0;
  return (
    <PageActionsContext.Provider value={registry}>
      <View style={styles.page}>
        <QuickActionsRoomContext.Provider value={room}>
          <QuickActionsScrollContext.Provider value={shown ? onScroll : null}>
            <QuickActionsRoomFilledContext.Provider value={example !== null}>
              <View
                style={styles.page}
                accessibilityElementsHidden={open}
                importantForAccessibility={open ? "no-hide-descendants" : "auto"}
                testID="quick-actions-host-page"
              >
                {children}
              </View>
            </QuickActionsRoomFilledContext.Provider>
          </QuickActionsScrollContext.Provider>
        </QuickActionsRoomContext.Provider>
        {shown && under !== null ? (
          <QuickActionsButton
            pageActions={actions}
            quickActions={quickActions}
            away={down}
            bottom={under + quickActionsGap(theme)}
            onQuickAction={openQuickAction}
            onChoose={business ? undefined : openQuickActionsSettings}
            onOpenChange={setMenuOpen}
          />
        ) : null}
        {switchShown ? (
          <HostSwitch
            offered={example.offered}
            chosen={example.id}
            onPick={example.pick}
            bottom={switchUnder + quickActionsGap(theme)}
            onHeight={setSwitchHeight}
          />
        ) : null}
      </View>
    </PageActionsContext.Provider>
  );
}

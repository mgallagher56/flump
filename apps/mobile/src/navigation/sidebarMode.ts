import { createContext, useContext, useState } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { SIDEBAR_WIDTH, sidebarColumnWidth } from "../components/Sidebar/Sidebar.styles";
import { MOBILE_WIDTH_STEPS } from "../theme/pageColumn";
import { useRememberedOpen } from "../theme/SectionOpenProvider/SectionOpenProvider";

/**
 * The least room the pages keep beside the sidebar: what a window at the mobile tablet step (600,
 * CROSS-PLATFORM.md) leaves beside the sidebar at the default text size.
 */
const PAGES_BESIDE_SIDEBAR_MIN = MOBILE_WIDTH_STEPS.tablet - SIDEBAR_WIDTH;

/**
 * Whether a window this wide, less its left and right safe areas, has the sidebar in place of the
 * bottom tab bar (tablet plan, piece 2): when the sidebar at this text size (`sidebarColumnWidth`)
 * still leaves the pages the room they have beside it in a 600 point window at the default size.
 * At the default size that is from 600 (the tablet step); at 200% text from 864, so an iPad mini
 * in portrait keeps the tab bar rather than a sidebar whose names break inside words. A phone, or
 * a Split View or Slide Over window narrower than that, keeps the tab bar. Collapsed to icons it
 * asks for the same room, so there is always room to open it.
 */
export function isSidebarWidth(
  width: number,
  insetLeft = 0,
  insetRight = 0,
  fontScale = 1,
): boolean {
  return width - insetLeft - insetRight - sidebarColumnWidth(fontScale) >= PAGES_BESIDE_SIDEBAR_MIN;
}

/**
 * The window's own answer, from its width, its text size and its side safe areas (the root safe
 * area provider). Read once, by the signed-in layout, which hands it down in `SidebarModeContext`:
 * the pages beside the sidebar get their own safe areas, with no left inset, so a page working it
 * out again could disagree at the edge.
 */
export function useSidebarWidth(): boolean {
  const { width, fontScale } = useWindowDimensions();
  // Read from the context (null outside a provider, as in some tests) rather than the hook, which throws.
  const insets = useContext(SafeAreaInsetsContext);
  return isSidebarWidth(width, insets?.left ?? 0, insets?.right ?? 0, fontScale);
}

/** Whether the signed-in app shows the sidebar now. False outside the signed-in layout. */
export const SidebarModeContext = createContext(false);

/** Whether the sidebar is collapsed to one icon for each area. */
export const SidebarRailContext = createContext(false);

/** The names the sidebar's state is remembered under: web's, and one for a window held upright. */
const SIDE_MENU = "app.side-menu";
const SIDE_MENU_UPRIGHT = "app.side-menu.upright";

/**
 * Whether the sidebar is collapsed, and the setter, remembered on this device. A window held upright
 * has a state of its own, and starts collapsed there: open, the menu takes a third of an iPad's
 * width (owner, 25 December 2026). In Settings, which has a list of its own beside the page picked
 * from it, it collapses by itself; opened there, it stays open until the person leaves Settings,
 * and neither is remembered (owner, the same day).
 */
export function useSidebarRailState(inSettings: boolean): [boolean, (rail: boolean) => void] {
  const { width, height } = useWindowDimensions();
  const [openWide, setOpenWide] = useRememberedOpen(SIDE_MENU, true);
  const [openUpright, setOpenUpright] = useRememberedOpen(SIDE_MENU_UPRIGHT, false);
  const [openInSettings, setOpenInSettings] = useState(false);
  if (!inSettings && openInSettings) {
    setOpenInSettings(false);
  }
  if (inSettings) {
    return [!openInSettings, (rail) => setOpenInSettings(!rail)];
  }
  return height > width
    ? [!openUpright, (rail) => setOpenUpright(!rail)]
    : [!openWide, (rail) => setOpenWide(!rail)];
}

/** Whether the sidebar beside the page lists every page: open, not collapsed to icons. */
export function useSidebarListsPages(): boolean {
  const rail = useContext(SidebarRailContext);
  return useSidebarNav() && !rail;
}

/**
 * Whether the signed-in app shows the sidebar (no tab bar, no floating plus, no header menu button,
 * every switched-on page opening as its tab). Changes live as the window turns or is resized.
 */
export function useSidebarNav(): boolean {
  return useContext(SidebarModeContext);
}

import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { SIDEBAR_WIDTH, sidebarColumnWidth } from "../components/Sidebar/Sidebar.styles";
import { MOBILE_WIDTH_STEPS } from "../theme/pageColumn";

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
 * a Split View or Slide Over window narrower than that, keeps the tab bar.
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
 * The window's own answer, from its width, its text size and the side safe areas of the window (the root safe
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

/**
 * Whether the signed-in app shows the sidebar (no tab bar, no floating plus, no header menu button,
 * every switched-on page opening as its tab). Changes live as the window turns or is resized.
 */
export function useSidebarNav(): boolean {
  return useContext(SidebarModeContext);
}

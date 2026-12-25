import { cva } from "@repo/ui/styled-system/css";

/**
 * The menu's place, as tall as the page beside it. It asks for no height of its own (the panel in
 * it does not either), so on a short page the footer still ends at the foot of the screen.
 */
export const sideMenuPlace = cva({
  base: { display: "none", _navSide: { display: "block" }, flexShrink: "0" },
});

/**
 * On tablets only: below the nav breakpoint the bottom bar is the menu, and from navWide the top
 * bar's links. It stays under the sticky top bar at the window's height, or the page's where that
 * is less, and scrolls by itself. The widths are in rem, so the names keep their room at a larger
 * text size.
 */
export const sideMenuPanel = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    // At a much larger text size it leaves the page most of the window.
    width: "calc(min(15rem, 40vw) + env(safe-area-inset-left))",
    _menuRail: { width: "calc(4rem + env(safe-area-inset-left))" },
    position: "sticky",
    top: "var(--app-header-offset)",
    height: "0",
    minHeight: "min(100%, calc(100dvh - var(--app-header-offset)))",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    paddingBlock: "3",
    paddingInlineStart: "calc(token(spacing.1) + env(safe-area-inset-left))",
    paddingInlineEnd: "1",
    backgroundColor: "surface.card",
    borderInlineEndWidth: "1px",
    borderInlineEndStyle: "solid",
    borderInlineEndColor: "border",
  },
});

/** The menu and the page side by side. It takes the height the header and footer leave. */
export const besideSideMenu = cva({
  base: {
    flex: "1",
    display: "flex",
    flexDirection: "column",
    _navSide: { flexDirection: "row" },
  },
});
/** The page beside the menu. It may be narrower than the content it holds, never pushed wider. */
export const besideSideMenuPage = cva({
  base: { flex: "1", minWidth: "0", display: "flex", flexDirection: "column" },
});

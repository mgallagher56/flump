import { cva } from "@repo/ui/styled-system/css";

/**
 * Signed-in app footer spacing. Below the nav breakpoint the fixed `MobileBottomBar` covers the
 * bottom of the page, so the footer's own padding reserves its height: the footer line ends just
 * above the bar, never under it, and adds no empty band above it.
 */
export const appFooterSpacing = cva({
  base: {
    // No top margin: the page's own bottom padding (PageBody, the section gap) is the space above
    // the footer line. Both together left 112px under a page's last block and 36px above it.
    marginTop: "0",
    paddingInline: { base: "4", md: "6" },
    paddingBottom: {
      // The phone quick actions button sits above the bar: its offset keeps the footer line clear.
      base: "calc(token(spacing.3) + var(--app-bottom-bar-offset, 0px) + var(--app-quick-actions-offset, 0px) + env(safe-area-inset-bottom, 0px))",
      _navInline: "3",
    },
    "& > div": {
      maxWidth: "1536px",
      marginInline: "auto",
      paddingInline: { base: "0", _navInline: "4" },
    },
  },
});

/** "Send feedback" is a button that looks like the footer's links: no button chrome. */
export const appFooterFeedbackButton = cva({
  base: {
    appearance: "none",
    backgroundColor: "transparent",
    borderWidth: "0",
    padding: "0",
    cursor: "pointer",
    fontFamily: "inherit",
  },
});

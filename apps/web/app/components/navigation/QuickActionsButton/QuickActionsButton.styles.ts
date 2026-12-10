import { cva } from "@repo/ui/styled-system/css";

/**
 * The phone quick actions button (owner, 10 Dec 2026): 56px, round, filled primary, fixed above
 * the bottom bar at the right, clear of the safe areas. From md the section spots hold each page's
 * main action and the button is not drawn, at the same width the section spots appear.
 *
 * The wrapper holds the position: the button's own recipe sets `position: relative`, which would
 * otherwise win over a fixed position given to the button itself. The round shape and the lift
 * go on the button through the wrapper, so they win over the recipe's radius and shadow.
 */
export const quickActionsSpot = cva({
  base: {
    display: { base: "block", md: "none" },
    position: "fixed",
    zIndex: "header",
    right: "max(token(spacing.4), calc(env(safe-area-inset-right, 0px) + token(spacing.2)))",
    bottom:
      "calc(var(--app-bottom-bar-offset, 0px) + env(safe-area-inset-bottom, 0px) + token(spacing.3))",
    "& > button": { rounded: "full", boxShadow: "floating" },
  },
});

/** The menu fits the room above the button and scrolls inside it, at 320px and at 200% text. */
export const quickActionsMenu = cva({
  base: {
    maxHeight: "var(--radix-dropdown-menu-content-available-height)",
    overflowY: "auto",
    overscrollBehavior: "contain",
  },
});

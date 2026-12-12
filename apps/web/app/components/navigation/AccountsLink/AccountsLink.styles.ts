import { cva } from "@repo/ui/styled-system/css";

/**
 * The header's Accounts link (owner decision, 12 December 2026): Accounts left the main menu, so
 * the top bar keeps it one click away beside the account menu. From the nav breakpoint only: below
 * it the drawer's footer rows and Home's net worth card reach it, and the phone top bar has no room.
 * A round icon button from the nav breakpoint, as the theme switch is compact there, so the inline
 * menu keeps its room beside the pause and theme controls; the pill gains its label from navRoomy.
 * 36px for a mouse and 44px on a touch screen.
 */
export const accountsLink = cva({
  base: {
    display: "none",
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    gap: "1.5",
    flexShrink: "0",
    minHeight: "36px",
    minWidth: "36px",
    paddingInline: "0",
    borderRadius: "full",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    color: "text.primary",
    textStyle: "label.md",
    whiteSpace: "nowrap",
    textDecoration: "none",
    "@media (pointer: coarse)": { minHeight: "touch", minWidth: "touch" },
    _navInline: { display: "inline-flex" },
    _navRoomy: { paddingInline: "3" },
    _hover: { backgroundColor: "surface.hover" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    '&[aria-current="page"]': {
      borderColor: "primary.border",
      backgroundColor: "primary.subtle",
    },
  },
});

export const accountsIcon = cva({ base: { color: "primary", flexShrink: "0" } });

/**
 * The label: read out at every width, written out from navRoomy (hidden by hand, not the srOnly
 * utility, whose reset sets white-space back to normal).
 */
export const accountsLabel = cva({
  base: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clip: "rect(0, 0, 0, 0)",
    whiteSpace: "nowrap",
    margin: "-1px",
    _navRoomy: {
      position: "static",
      width: "auto",
      height: "auto",
      overflow: "visible",
      clip: "auto",
      margin: "0",
    },
  },
});

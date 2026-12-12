import { cva } from "@repo/ui/styled-system/css";

/**
 * The header's Accounts link (owner decision, 12 December 2026): Accounts left the main menu, so
 * the top bar keeps it one click away beside the account menu. From the nav breakpoint only: below
 * it the drawer's footer rows and Home's net worth card reach it, and the phone top bar has no room.
 * A pill with the scales icon and label, 36px high for a mouse and 44px on a touch screen.
 */
export const accountsLink = cva({
  base: {
    display: "none",
    alignItems: "center",
    gap: "1.5",
    flexShrink: "0",
    minHeight: "36px",
    paddingInline: "3",
    borderRadius: "full",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    color: "text.primary",
    textStyle: "label.md",
    whiteSpace: "nowrap",
    textDecoration: "none",
    "@media (pointer: coarse)": { minHeight: "touch" },
    _navInline: { display: "inline-flex" },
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

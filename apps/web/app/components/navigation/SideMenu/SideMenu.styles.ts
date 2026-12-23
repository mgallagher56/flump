import { cva } from "@repo/ui/styled-system/css";
import { navDrawerFillHover } from "../navPill.styles";

/** Collapses the menu to icons, and opens it again: one button, so focus stays on it. */
export const sideMenuToggle = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    flexShrink: "0",
    width: "100%",
    minHeight: "11",
    px: "3",
    borderRadius: "lg",
    borderWidth: "0",
    bg: "transparent",
    textStyle: "label.md",
    color: "text.secondary",
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    ...navDrawerFillHover,
    _menuRail: { justifyContent: "center", px: "0" },
  },
});

/** What the toggle shows while the menu is open, and while it is collapsed. */
export const sideMenuWhenOpen = cva({
  base: { display: "contents", _menuRail: { display: "none" } },
});
export const sideMenuWhenRail = cva({
  base: { display: "none", _menuRail: { display: "contents" } },
});

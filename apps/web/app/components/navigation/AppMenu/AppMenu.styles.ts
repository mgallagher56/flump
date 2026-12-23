import { cva } from "@repo/ui/styled-system/css";
import { navDrawerFillHover, navPillCurrent } from "../navPill.styles";

export const menuList = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", width: "100%" },
});

/** A row: 48px tall for touch, its icon beside its name; collapsed, its icon alone. */
const row = {
  display: "flex",
  alignItems: "center",
  gap: "3",
  width: "100%",
  minHeight: "12",
  px: "3",
  py: "2",
  borderRadius: "lg",
  borderWidth: "0",
  bg: "transparent",
  textAlign: "start",
  textStyle: "body.md",
  fontWeight: "bold",
  color: "text.primary",
  textDecoration: "none",
  cursor: "pointer",
  _focusVisible: {
    outline: "2px solid",
    outlineColor: "border.focusRing",
    outlineOffset: "2px",
  },
  // Hover is a fill only, never the current row's raised pill (navPill.styles).
  ...navDrawerFillHover,
} as const;

export const menuRow = cva({
  base: {
    ...row,
    // The hidden name is placed against the row, so it never adds to what the menu scrolls.
    // The icon stands for the page by itself there, so it is drawn at 32px, not 24.
    _menuRail: {
      justifyContent: "center",
      position: "relative",
      px: "0",
      "& > :first-child": { transform: "scale(1.3334)" },
    },
  },
  variants: {
    current: { true: navPillCurrent, false: {} },
    inGroup: { true: { paddingInlineStart: "6", _menuRail: { paddingInlineStart: "0" } } },
  },
});

/** An area's name, which opens and folds its pages; collapsed, every page shows and it goes. */
export const menuGroupButton = cva({
  base: { ...row, _menuRail: { display: "none" } },
  /** Folded with the current page inside: marked in its place, as the iPad app does. */
  variants: { current: { true: navPillCurrent, false: {} } },
});

export const menuGroup = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    // Collapsed, a hairline parts each area from the last in place of its name.
    _menuRail: {
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
      paddingTop: "1",
    },
  },
});

export const menuGroupPages = cva({
  base: { flexDirection: "column", gap: "1", _menuRail: { display: "flex" } },
  variants: { open: { true: { display: "flex" }, false: { display: "none" } } },
});

export const menuChevron = cva({
  base: {
    marginInlineStart: "auto",
    flexShrink: "0",
    color: "text.muted",
    _motionSafe: {
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
  },
  variants: { open: { true: { transform: "rotate(180deg)" }, false: {} } },
});

/**
 * The name, with a "Coming soon" tag under it so the tag never squeezes it. Collapsed, only screen
 * readers get it; `RailTooltip` shows it on hover and focus.
 */
export const menuText = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "1",
    minWidth: "0",
    _menuRail: { srOnly: true },
  },
});

export const menuSignOut = cva({ base: { display: "flex", width: "100%", margin: "0" } });

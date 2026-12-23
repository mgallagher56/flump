import { cva } from "@repo/ui/styled-system/css";
import { navDrawerFillHover, navPillCurrent } from "../navPill.styles";

/**
 * The drawer's groups, 6px apart: with the label's own space above it (4px margin, 10px padding)
 * and 2px under it, each label and row sits where the prototype's drawer puts it at 390.
 */
export const mobileMenuContainer = cva({
  base: { display: "flex", flexDirection: "column", gap: "1.5", width: "100%" },
});

/**
 * Where a drawer group or row is left out: "navInline" for one the header shows from the nav breakpoint,
 * "navCollapsed" for one the phone bottom bar already shows (a tab the person picked).
 */
const drawerHide = {
  navInline: { _navInline: { display: "none" } },
  navCollapsed: { _navCollapsed: { display: "none" } },
} as const;

/** A labelled group of drawer rows ("Savings and retirement"), a quiet heading over its pages. */
export const mobileSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "1.5" },
  variants: { hide: drawerHide },
});

export const mobileSectionHeading = cva({
  base: {
    // Sentence case, no tracking (P7.3): a quiet group label, not an eyebrow.
    textStyle: "label.sm",
    color: "text.muted",
    px: "3",
    pt: "2.5",
    pb: "0.5",
    marginTop: "1",
  },
});

/** Drawer link: full width, left aligned, 48px tall for touch. */
export const mobileLink = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    width: "100%",
    minHeight: "12",
    px: "3",
    py: "2",
    borderRadius: "lg",
    fontSize: "lg",
    lineHeight: "subheading",
    fontWeight: "bold",
    color: "text.primary",
    textDecoration: "none",
    gap: "3",
    bg: "transparent",
    borderWidth: 0,
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    // Hover in the drawer is a fill only, never the current row's raised pill (navPill.styles).
    ...navDrawerFillHover,
  },
  variants: {
    active: {
      true: { ...navPillCurrent, fontWeight: "bold" },
      false: {},
    },
    hide: drawerHide,
  },
});

export const linkIcon = cva({
  base: { display: "inline-flex", alignItems: "center" },
});

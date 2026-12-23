import { cva } from "@repo/ui/styled-system/css";

/**
 * The navigation pill (app redesign W4, prototype r4 sections 2 and 6): the current page's raised
 * pill in the drawer and the All features grid, as the top bar draws it, and the plain fill their
 * rows take on hover. The recipes that use these spread the objects, so a row's own fill and the
 * pill's merge into one class per property instead of two classes racing in stylesheet order.
 * `navPillTile` below uses both here, so Panda always extracts their classes from this file,
 * whichever files spread them.
 */

/**
 * Hover in the drawer is a fill only (coordinator ruling, 3 Dec 2026): surface.subtle under
 * text.primary, a proven pair in both themes, with no edge, outline or mint ink, so it never reads
 * as the current tile's raised pill. Forced colours drop the fill, so there the hover draws a 1px
 * Highlight outline inside the row instead, except on a focus-visible row, whose focus ring wins.
 * It lives here, beside the top bar's pill, because the site header files set no media query of
 * their own (the shared chrome law).
 */
export const navDrawerFillHover = {
  "@media (hover: hover)": {
    "&:not([aria-current='page']):hover": {
      bg: "surface.subtle",
      color: "text.primary",
    },
    // A focused row keeps its focus ring in forced colours: the hover outline skips it.
    "&:not([aria-current='page']):not(:focus-visible):hover": {
      _highContrast: { outline: "1px solid Highlight", outlineOffset: "-1px" },
    },
  },
} as const;

/**
 * The current page's raised mint pill, as the top bar draws it (W1, spec 2.11). Forced colours
 * drop the fill, gradient and shadow, so the current row keeps a Highlight outline there.
 */
export const navPillCurrent = {
  bg: "primary.subtle",
  backgroundImage: "token(gradients.navPill)",
  boxShadow: "navPill",
  color: "primary",
  _highContrast: {
    backgroundImage: "none",
    outlineWidth: "2px",
    outlineStyle: "solid",
    outlineColor: "Highlight",
    outlineOffset: "-2px",
  },
} as const;

/** The hover fill, the current page's pill and the ink of one tile in the All features grid. */
export const navPillTile = cva({
  base: navDrawerFillHover,
  variants: {
    current: {
      true: { ...navPillCurrent, fontWeight: "bold" },
      false: { color: "text.primary", fontWeight: "medium" },
    },
  },
});

import { cva } from "@repo/ui/styled-system/css";

/**
 * The navigation pill, shared by the top bar's links and the drawer's rows and footer tiles (app
 * redesign W4, prototype r4 sections 2 and 6). The recipes that use these spread the objects, so a
 * row's own fill and the pill's merge into one class per property instead of two classes racing in
 * stylesheet order. `navPillLink` below uses both here, so Panda always extracts their classes
 * from this file, whichever files spread them.
 */

/**
 * Hover is a lighter pill than the current page's, on a device that hovers: the subtle surface
 * with the pill's lit edge and the mint ink. primary on surface.subtle is in the contrast matrix.
 */
export const navPillHover = {
  "@media (hover: hover)": {
    "&:not([aria-current='page']):hover": {
      bg: "surface.subtle",
      boxShadow: "navPill",
      color: "primary",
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

/**
 * A top bar link or group trigger: the button recipe's look plus the lighter pill on hover (the
 * top bar's current page keeps the button recipe's own pill, so `current` stays off there).
 */
export const navPillLink = cva({
  base: navPillHover,
  variants: { current: { true: navPillCurrent, false: {} } },
  defaultVariants: { current: false },
});

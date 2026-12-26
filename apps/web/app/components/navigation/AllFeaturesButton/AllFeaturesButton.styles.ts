import { cva } from "@repo/ui/styled-system/css";

/**
 * The top bar's All features button, from navWide, where the bar's links are the only menu, and its
 * Search button: a round icon button like the Accounts link beside it, 44px on a touch screen.
 */
export const allFeaturesButton = cva({
  base: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: "0",
    minHeight: "36px",
    minWidth: "36px",
    padding: "0",
    borderRadius: "full",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "transparent",
    color: "primary",
    cursor: "pointer",
    "@media (pointer: coarse)": { minHeight: "touch", minWidth: "touch" },
    _hover: { backgroundColor: "surface.hover" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
  variants: {
    from: {
      tablet: { display: { base: "none", md: "inline-flex", _navTight: "none" } },
      navWide: { display: "none", _navWide: { display: "inline-flex" } },
    },
  },
  defaultVariants: { from: "navWide" },
});

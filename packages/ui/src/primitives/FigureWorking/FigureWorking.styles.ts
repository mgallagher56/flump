import { cva } from "../../../styled-system/css";

/**
 * Compact inline stamp trigger layered on `IconButton` (ghost, sm), matching `InfoTip`.
 * Uses `&&` so sizing overrides the base button recipe, while `HeroFigure`'s high-specificity
 * hero-ink rule still applies on `surface.hero`.
 */
export const figureWorkingTriggerRecipe = cva({
  base: {
    verticalAlign: "middle",
    borderRadius: "full",
    flexShrink: "0",
    "&&": {
      width: "6",
      height: "6",
      padding: "0",
      minWidth: "0",
      minHeight: "0",
      marginBlock: "-3px",
      color: "text.muted",
    },
    "&&:hover": { color: "text.primary" },
    // The stamp sits inline in a figure's label, so it never moves: no hover lift or press scale
    // from the base button (opening a working must not shift the trigger or the line).
    "&&:is(:hover, [data-hover], :active, [data-active])": { transform: "none" },
    // Open shows on the stamp's own disc, never the button's box: on touch the box is the 44px
    // target, which reaches over the label beside it, so a fill there would cover its words.
    "&&[data-state='open']": { color: "primary" },
    "&&[data-state='open'] > svg": {
      boxSizing: "content-box",
      padding: "3px",
      margin: "-3px",
      borderRadius: "full",
      background: "primary.subtle",
    },
    "@media (any-pointer: coarse)": {
      "&&": {
        width: "touch",
        height: "touch",
        minWidth: "touch",
        minHeight: "touch",
        marginBlock: "-13px",
        marginInline: "-10px",
      },
      // A tap leaves :hover stuck on touch screens, so the box keeps no hover or press fill.
      "&&:is(:hover, [data-hover], :active, [data-active])": { backgroundColor: "transparent" },
    },
    _highContrast: {
      // Transparent, not Canvas: on touch the 44px box reaches over the label beside it.
      "&&": {
        color: "ButtonText",
        backgroundColor: "transparent",
      },
      "&&[data-state='open'] > svg": {
        color: "HighlightText",
        background: "Highlight",
      },
      "&&:focus-visible": {
        outlineColor: "Highlight",
      },
    },
  },
});

export const figureWorkingBodyRecipe = cva({
  base: {
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

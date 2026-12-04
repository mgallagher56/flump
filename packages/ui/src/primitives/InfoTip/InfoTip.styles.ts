import { cva } from "../../../styled-system/css";

/**
 * Compact inline sizing layered on `IconButton` (ghost, sm). `&&` raises specificity so these win
 * over the button's own size classes regardless of stylesheet order.
 */
export const infoTipTriggerRecipe = cva({
  base: {
    verticalAlign: "middle",
    borderRadius: "full",
    "&&": {
      width: "24px",
      height: "24px",
      padding: "0",
      minWidth: "0",
      minHeight: "0",
      color: "text.muted",
    },
    "&&:hover": { color: "text.primary" },
    // Open shows on the icon's own disc, never the button's box: on touch the box is the 44px
    // target, which reaches over the words beside it, so a fill there would cover them.
    "&&[data-state='open']": { color: "primary" },
    "&&[data-state='open'] > svg": {
      boxSizing: "content-box",
      padding: "3px",
      margin: "-3px",
      borderRadius: "full",
      background: "primary.subtle",
    },
    // Keep a 44px touch target on touch devices.
    "@media (any-pointer: coarse)": {
      "&&": {
        width: "touch",
        height: "touch",
        minWidth: "touch",
        minHeight: "touch",
        margin: "-10px",
      },
      // A tap leaves :hover stuck on touch screens, so the box keeps no hover or press fill.
      "&&:is(:hover, [data-hover], :active, [data-active])": { backgroundColor: "transparent" },
    },
    _highContrast: {
      "&&": { color: "ButtonText", backgroundColor: "transparent" },
      "&&[data-state='open'] > svg": { color: "HighlightText", background: "Highlight" },
      "&&:focus-visible": { outlineColor: "Highlight" },
    },
  },
});

export const infoTipDefinitionRecipe = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

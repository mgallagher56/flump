import { cva } from "../../../styled-system/css";

/** A one-row grid, so its height can run from nothing to its content's without measuring it. */
export const disclosurePanelRecipe = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "1fr",
    minWidth: "0",
    width: "100%",
    _hidden: { display: "none" },
    // Only after the reader opens or closes it: a panel that starts open is drawn still.
    "&[data-animate]": {
      _motionSafe: {
        animationName: "discloseOpen",
        animationDuration: "base",
        animationTimingFunction: "enter",
        _closed: {
          animationName: "discloseClose",
          animationTimingFunction: "exit",
          // Holds the last frame until it unmounts or hides.
          animationFillMode: "forwards",
        },
      },
    },
  },
  variants: {
    gap: {
      "3": { "--disclosure-gap": "{spacing.3}" },
      "4": { "--disclosure-gap": "{spacing.4}" },
      "5": { "--disclosure-gap": "{spacing.5}" },
    },
    // Hidden on screen only. Not the hidden attribute, which the reset hides even in print.
    printClosed: { true: { "&[data-hidden]": { display: "none", _print: { display: "grid" } } } },
  },
});

/** Lets the row shrink past its content; a block of its own, so the content's margins stay in it. */
export const disclosureClipRecipe = cva({
  base: { display: "flow-root", minHeight: "0", minWidth: "0" },
});

import { cva } from "../../../styled-system/css";

/**
 * Document card pictures (STYLE-GUIDE 8.3). The grid is 300 wide and the picture is never drawn
 * narrower than 280px, so its smallest text (13 grid units) stays at 12px or more at any width
 * (`DOCUMENT_MIN_WIDTH` in `Illustration.documents.ts`). It grows up to the size's cap.
 */
export const documentRecipe = cva({
  base: {
    display: "block",
    width: "100%",
    minWidth: "280px",
    height: "auto",
    flexShrink: 0,
    overflow: "visible",
    "&[data-scene-settle]": {
      _motionSafe: {
        "html:not([data-motion=reduce]) &": {
          animationName: "slideUp",
          animationDuration: "scene",
          animationTimingFunction: "settle",
          animationFillMode: "both",
        },
      },
      _motionReduce: { animation: "none" },
    },
    // Forced colours (Windows contrast themes) may leave SVG fills as authored, so the system pair
    // is set on everything: every shape on Canvas with a CanvasText edge, every word in CanvasText,
    // no shadows. A coloured band under light words can then never survive under CanvasText.
    _highContrast: {
      "& text": { fill: "CanvasText" },
      "& rect, & circle, & path": { fill: "Canvas", stroke: "CanvasText" },
      "& [data-doc-shadow]": { display: "none" },
    },
  },
  variants: {
    size: {
      sm: { maxWidth: "280px" },
      md: { maxWidth: "xs" },
      lg: { maxWidth: "360px" },
      xl: { maxWidth: "400px" },
    },
  },
  defaultVariants: { size: "md" },
});

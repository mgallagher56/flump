import { cva } from "@repo/ui/styled-system/css";

/** Only as wide as the figure, so its small and large sizes keep one shape as it grows. */
export const sharedFigure = cva({ base: { display: "inline-block", maxWidth: "100%" } });

/** The copy that moves from one page to the next: over the page, under the bars, and never tapped. */
export const carriedFigure = cva({
  base: {
    position: "fixed",
    top: "0",
    left: "0",
    zIndex: "1",
    transformOrigin: "top left",
    whiteSpace: "nowrap",
    pointerEvents: "none",
    _before: { content: "attr(data-carried)" },
  },
});

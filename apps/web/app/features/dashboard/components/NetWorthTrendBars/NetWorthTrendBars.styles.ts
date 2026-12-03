import { sva } from "@repo/ui/styled-system/css";

/**
 * The Home hero's trend bars, drawn on `surface.hero` only (A3, G7, R9). Colour comes from the
 * hero's own ink through `currentColor`, so each pair reaches 3:1 (non-text marks, WCAG 1.4.11):
 * - earlier months, zero line and gap dots: `text.onHero` at 60% opacity;
 * - the latest month: solid rounded bar in `text.heroFigure` at full opacity.
 * Forced colours keep the fills in `CanvasText`.
 */
export const trendBars = sva({
  slots: ["root", "plot", "earlier", "latest", "zero"],
  base: {
    root: { display: "block", minWidth: "0" },
    plot: {
      display: "block",
      height: "4.75rem",
      width: "auto",
      maxWidth: "100%",
      overflow: "visible",
      forcedColorAdjust: "none",
    },
    earlier: {
      color: "text.onHero",
      _highContrast: { color: "CanvasText" },
    },
    latest: {
      color: "text.heroFigure",
      _highContrast: { color: "CanvasText" },
    },
    zero: {
      color: "text.onHero",
      _highContrast: { color: "CanvasText" },
    },
  },
});

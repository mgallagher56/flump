import { sva } from "@repo/ui/styled-system/css";

/**
 * The Home hero's trend bars, drawn on `surface.hero` only (A3, G7, R9). Colour comes from the
 * hero's own ink through `currentColor`, so each pair reaches 3:1 (non-text marks, WCAG 1.4.11):
 * - earlier months, zero line and gap dots: `text.onHero` at 60% opacity;
 * - the highlighted month: solid rounded bar in `text.heroFigure` at full opacity. At rest that is
 *   the latest month; while a month is selected (pointed, tapped or focused) the highlight moves to
 *   it, the latest drops to the earlier months' look, and a dot sits above the selected bar (H9).
 * Forced colours keep the fills in `CanvasText`.
 *
 * The readout (C8) names the pointed, tapped or focused month in `text.onHero`, the hero's own
 * text ink (AA in both themes). It is placed absolutely so it never moves the card, under the plot
 * in the card's end padding at every width (above it, it met the corner buttons).
 */

export const trendBars = sva({
  slots: ["root", "plot", "earlier", "latest", "selected", "zero", "ring", "hit", "readout"],
  base: {
    root: {
      position: "relative",
      display: "block",
      width: "fit-content",
      maxWidth: "100%",
      minWidth: "0",
    },
    plot: {
      display: "block",
      height: "4.75rem",
      width: "auto",
      maxWidth: "100%",
      overflow: "visible",
      forcedColorAdjust: "none",
      // The bars rise from their baseline the first time they are seen (`useDrawOnce`).
      "[data-draw] > &": {
        _motionSafe: { animation: "drawUp token(durations.draw) token(easings.standard) both" },
        _print: { animation: "none" },
      },
      "[data-draw=waiting] > &": { animationPlayState: "paused" },
    },
    earlier: {
      color: "text.onHero",
      _highContrast: { color: "CanvasText" },
    },
    latest: {
      color: "text.heroFigure",
      _highContrast: { color: "CanvasText" },
    },
    // The selected month's marker dot (H9), in the figure's ink at full strength.
    selected: {
      color: "text.heroFigure",
      _highContrast: { color: "Highlight" },
    },
    zero: {
      color: "text.onHero",
      _highContrast: { color: "CanvasText" },
    },
    ring: {
      color: "text.onHero",
      _highContrast: { color: "Highlight" },
    },
    hit: { cursor: "default" },
    readout: {
      position: "absolute",
      insetInlineEnd: "0",
      top: "100%",
      margin: "0",
      textStyle: "label.sm",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      color: "text.onHero",
      _highContrast: { color: "CanvasText" },
      // Under the plot at every width: above it, it ran into the info and pencil buttons now in
      // the card's top right corner (H7).
    },
  },
});

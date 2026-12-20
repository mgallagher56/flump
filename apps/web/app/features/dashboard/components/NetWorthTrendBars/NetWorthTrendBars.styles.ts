import { sva } from "@repo/ui/styled-system/css";

/**
 * The Home hero's trend bars, drawn on `surface.hero` only (A3, G7, R9). Colour comes from the
 * hero's own ink through `currentColor`, so each pair reaches 3:1 (non-text marks, WCAG 1.4.11):
 * - earlier months, zero line and gap dots: `text.onHero` at 60% opacity;
 * - the latest month: solid rounded bar in `text.heroFigure` at full opacity;
 * - the selected month (pointed, tapped or focused): its bar at full opacity and a dot above it in
 *   `text.heroFigure`, so it differs from the latest month at rest in both themes (H9).
 * Forced colours keep the fills in `CanvasText`.
 *
 * The readout (C8) names the pointed, tapped or focused month in `text.onHero`, the hero's own
 * text ink (AA in both themes). It is placed absolutely so it never moves the card: above the
 * plot when the hero is wide enough to sit the bars beside the figure (empty card space there),
 * under the plot in the card's end padding when the bars sit under the figure.
 */

/** Same breakpoint as `HeroFigure`'s WIDE_CARD: the aside sits beside the figure. */
const BESIDE_FIGURE = "@container hero-figure (min-width: 30rem)";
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
      // Padding, not margin, so the pointer crosses no gap between the plot and the readout.
      [BESIDE_FIGURE]: { top: "auto", bottom: "100%", pb: "1", textStyle: "label.md" },
    },
  },
});

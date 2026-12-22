import { cva } from "../../../styled-system/css";

export const chartFigureRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    margin: "0",
    width: "100%",
  },
});

const LINES = "& :is(.recharts-line, .recharts-area)";
/** The layer that holds every series of bars, so a stack rises as one. */
const BARS = "& g:has(> .recharts-bar)";
const CALLED_OUT = "& .recharts-reference-dot";

/**
 * Holds the drawing, and draws its marks in the first time the chart is seen (`useDrawOnce`). A
 * window opens over the finished chart, so the axes, the gridlines and the scale are there from the
 * start and no mark ever shows a figure that is not its own. At rest nothing here applies.
 */
export const chartFigurePlot = cva({
  base: {
    "&[data-draw]": {
      _motionSafe: {
        [LINES]: { animation: "drawAcross token(durations.draw) token(easings.standard) both" },
        [BARS]: { animation: "drawUp token(durations.draw) token(easings.standard) both" },
        [CALLED_OUT]: { animation: "drawEnd token(durations.draw) token(easings.standard) both" },
      },
      // On paper the chart is always whole.
      _print: { [`${LINES}, ${BARS}, ${CALLED_OUT}`]: { animation: "none" } },
    },
    // Below the fold: held at the start until it scrolls into view.
    "&[data-draw=waiting]": {
      [`${LINES}, ${BARS}, ${CALLED_OUT}`]: { animationPlayState: "paused" },
    },
  },
});

/**
 * `heading.sm` carries the heading face with the wider word spacing that keeps "Your pension pot"
 * from reading as one word at semibold weight. Tracking is reset to the `normal` token so no
 * negative letter-spacing narrows the gaps again (R2-2).
 */
export const chartFigureTitle = cva({
  base: {
    textStyle: "heading.sm",
    letterSpacing: "normal",
    color: "text.primary",
    margin: "0",
  },
});

export const chartFigureSummary = cva({
  base: {
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const chartFigureData = cva({
  base: {
    // Each item in the data drawer (a summary list, then the table) gets the same gap; without it
    // a list sat flush on the table below (owner, 20 December 2026, Savings "Show data").
    display: "flex",
    flexDirection: "column",
    gap: "4",
    fontVariantNumeric: "tabular-nums",
    // Wide data tables scroll inside the drawer instead of the page (audit R-17).
    overflowX: "auto",
  },
});

export const chartFigureNotice = cva({
  base: { margin: "0" },
});

export const chartFigureLegend = cva({
  base: { margin: "0" },
});

export const chartFigureCaption = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", margin: "0" },
});

// One-line prompt drawn instead of a chart with too few points (plan P10.6).
export const chartFigurePrompt = cva({
  base: {
    margin: "0",
    py: "6",
    px: "4",
    textStyle: "body.sm",
    color: "text.secondary",
    textAlign: "center",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "dashed",
    borderColor: "border",
  },
});
